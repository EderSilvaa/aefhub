// AEF Hub: função "acervo". É a ponte entre o Hub e o Google Drive da AEF.
// O Drive é autorizado uma vez pela conta do Amor em Foco; o token fica só aqui no servidor.
// Cada pedido do Hub chega com o login do membro, e a função confere quem é antes de responder.
//
// Segredos que precisam estar no Supabase (Edge Functions > Secrets):
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET  credencial "Acervo do Hub" do Google Cloud
//   HUB_URL                                 endereço do Hub, para onde o Google volta depois do "Permitir"
// SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY o Supabase já fornece sozinho.

import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
const HUB_URL = (Deno.env.get("HUB_URL") || "").replace(/\/$/, "");
const REDIRECT_URI = `${SUPABASE_URL}/functions/v1/acervo/callback`;
const SCOPES = "openid email https://www.googleapis.com/auth/drive";
const DRIVE = "https://www.googleapis.com/drive/v3";
const FOLDER = "application/vnd.google-apps.folder";
const MEDIA_QUERY = "(mimeType contains 'image/' or mimeType contains 'video/')";

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "content-disposition",
  "Access-Control-Max-Age": "86400", // o navegador não repete a pergunta de permissão a cada pedido
};

class Falha extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ── Quem está pedindo ────────────────────────────────────────────────────────
type Membro = { email: string; nome: string; perfil: string; modulos: string[] };

async function membroDoPedido(req: Request): Promise<Membro> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Falha("Entre no Hub para ver o acervo.", 401);
  const { data, error } = await db.auth.getUser(token);
  const email = data?.user?.email?.toLowerCase();
  if (error || !email) throw new Falha("Sua sessão expirou. Entre de novo no Hub.", 401);
  const { data: membro } = await db.from("membros").select("email, nome, perfil, modulos, ativo").eq("email", email).maybeSingle();
  if (!membro?.ativo) throw new Falha("Este e-mail não está liberado no AEF Hub.", 403);
  return membro as Membro;
}

// o acervo é de todos: qualquer membro ativo vê e baixa (membroDoPedido já barra quem não está ativo)
const veAcervo = (_m: Membro) => true;
// quem tem o Marketing importa e salva versões protegidas
const cuidaDoAcervo = (m: Membro) => m.perfil === "super_admin" || (m.modulos || []).includes("marketing");
const configura = (m: Membro) => m.perfil === "super_admin";

// ── Conexão com o Drive ──────────────────────────────────────────────────────
type Conexao = { refresh_token: string | null; conta_email: string | null; pasta_raiz_id: string | null; pasta_raiz_nome: string | null };

async function lerConexao(): Promise<Conexao | null> {
  const { data } = await db.from("acervo_drive").select("refresh_token, conta_email, pasta_raiz_id, pasta_raiz_nome").eq("id", 1).maybeSingle();
  return data as Conexao | null;
}

let tokenCache: { token: string; vence: number } | null = null;

async function tokenDrive(): Promise<string> {
  if (tokenCache && tokenCache.vence > Date.now() + 60_000) return tokenCache.token;
  const conexao = await lerConexao();
  if (!conexao?.refresh_token) throw new Falha("O Drive da AEF ainda não foi conectado.", 409);
  const resposta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: conexao.refresh_token, grant_type: "refresh_token" }),
  });
  const dados = await resposta.json();
  if (!resposta.ok) {
    if (dados?.error === "invalid_grant") throw new Falha("A autorização do Drive foi revogada. O Super Admin precisa conectar de novo.", 409);
    throw new Falha("O Google não respondeu. Tente de novo em instantes.", 502);
  }
  tokenCache = { token: dados.access_token, vence: Date.now() + (dados.expires_in || 3600) * 1000 };
  return tokenCache.token;
}

async function drive(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await tokenDrive();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(path.startsWith("http") ? path : `${DRIVE}${path}`, { ...init, headers });
}

// O Google recusa pedidos quando vêm muitos juntos (429, ou 403 de limite) e às vezes falha sozinho (5xx).
// Só para leituras: espera um pouco e tenta de novo, até três vezes.
const passageiro = (status: number) => status === 429 || status >= 500;
async function driveInsistente(path: string): Promise<Response> {
  for (let vez = 0; ; vez += 1) {
    const resposta = await drive(path);
    if (resposta.ok || vez === 2) return resposta;
    const limite = resposta.status === 403 && /rate ?limit|quota/i.test(await resposta.clone().text().catch(() => ""));
    if (!passageiro(resposta.status) && !limite) return resposta;
    await resposta.body?.cancel();
    await new Promise(r => setTimeout(r, 400 * 2 ** vez + Math.random() * 300));
  }
}

async function driveJson(path: string, init: RequestInit = {}) {
  const resposta = await (init.method && init.method !== "GET" ? drive(path, init) : driveInsistente(path));
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const erro = new Falha(dados?.error?.message || "Erro no Google Drive.", resposta.status === 404 ? 404 : 502);
    throw erro;
  }
  return dados;
}

const q = (query: string) => encodeURIComponent(query);
const aspas = (texto: string) => texto.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

function idDoLink(link: string): string {
  const texto = (link || "").trim();
  const porPasta = texto.match(/folders\/([A-Za-z0-9_-]{10,})/);
  if (porPasta) return porPasta[1];
  const porId = texto.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (porId) return porId[1];
  if (/^[A-Za-z0-9_-]{10,}$/.test(texto)) return texto;
  throw new Falha("Não reconheci esse link. Copie o link da pasta no Drive (Compartilhar > Copiar link).");
}

let raizCache: { id: string; nome: string; vence: number } | null = null;

async function raiz(): Promise<{ id: string; nome: string }> {
  if (raizCache && raizCache.vence > Date.now()) return raizCache;
  const conexao = await lerConexao();
  if (!conexao?.refresh_token) throw new Falha("O Drive da AEF ainda não foi conectado.", 409);
  if (!conexao.pasta_raiz_id) throw new Falha("Falta escolher a pasta principal do acervo.", 409);
  raizCache = { id: conexao.pasta_raiz_id, nome: conexao.pasta_raiz_nome || "Acervo", vence: Date.now() + 30_000 };
  return raizCache;
}

// Árvore de pastas do acervo: a pasta principal e todas as subpastas dela, em qualquer nível.
// Guardada por dois minutos para não repetir a consulta a cada foto.
type Pasta = { id: string; nome: string; paiId: string | null; criadoEm: string };
let arvoreCache: { raizId: string; pastas: Map<string, Pasta>; vence: number } | null = null;

async function arvore(forcar = false): Promise<Map<string, Pasta>> {
  const r = await raiz();
  if (!forcar && arvoreCache && arvoreCache.raizId === r.id && arvoreCache.vence > Date.now()) return arvoreCache.pastas;
  if (!forcar) {
    // o índice guardado no banco já tem a árvore: evita reler o Drive inteiro
    const guardado = await lerIndice(r.id);
    if (guardado && Date.now() - guardado.em < 3600_000) {
      const doIndice = new Map(guardado.pastas.map(p => [p.id, { id: p.id, nome: p.nome, paiId: p.paiId, criadoEm: p.criadoEm }]));
      arvoreCache = { raizId: r.id, pastas: doIndice, vence: Date.now() + 120_000 };
      return doIndice;
    }
  }
  const pastas = new Map<string, Pasta>();
  pastas.set(r.id, { id: r.id, nome: r.nome, paiId: null, criadoEm: "" });
  let nivel = [r.id];
  for (let profundidade = 0; profundidade < 8 && nivel.length && pastas.size < 3000; profundidade += 1) {
    const grupos: string[][] = [];
    for (let i = 0; i < nivel.length; i += 40) grupos.push(nivel.slice(i, i + 40));
    const proximo: string[] = [];
    await Promise.all(grupos.map(async grupo => {
      const filtro = grupo.map(id => `'${id}' in parents`).join(" or ");
      let pageToken = "";
      do {
        const dados = await driveJson(`/files?q=${q(`(${filtro}) and mimeType='${FOLDER}' and trashed=false`)}&fields=nextPageToken,files(id,name,createdTime,parents)&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
        for (const f of dados.files || []) {
          if (pastas.has(f.id)) continue;
          const paiId = (f.parents || []).find((p: string) => grupo.includes(p)) || grupo[0];
          pastas.set(f.id, { id: f.id, nome: f.name, paiId, criadoEm: f.createdTime });
          proximo.push(f.id);
        }
        pageToken = dados.nextPageToken || "";
      } while (pageToken);
    }));
    nivel = proximo;
  }
  arvoreCache = { raizId: r.id, pastas, vence: Date.now() + 120_000 };
  return pastas;
}

// ── Índice do acervo ─────────────────────────────────────────────────────────
// Por pasta: quantas fotos e vídeos, de que dia são e qual a capa. Fica no banco (SQL 046) para a lista
// abrir na hora; o Hub pede para atualizar por trás quando está velho.
type PastaIndice = Pasta & { fotos: number; videos: number; data: string | null; capaId: string | null };
type Indice = { raizId: string; em: number; pastas: PastaIndice[] };
const INDICE_VELHO = 10 * 60_000;

async function lerIndice(raizId: string): Promise<Indice | null> {
  const { data } = await db.from("acervo_cache").select("dados").eq("chave", "indice").maybeSingle();
  const indice = data?.dados as Indice | undefined;
  return indice?.raizId === raizId ? indice : null;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Um dia de verdade, entre 2014 e amanhã (câmera com relógio errado não conta).
function diaValido(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  if (ano < 2014 || d.getTime() > Date.now() + 86400_000) return null;
  return d.toISOString().slice(0, 10);
}

// "Ceia 20.12.2025", "2025-12-20", "IMG-20251220-WA0001", "WhatsApp Image 2025-12-20 at…"
function diaNoTexto(texto: string): string | null {
  let m = texto.match(/(?<!\d)(20\d{2})[-_. ]?(0[1-9]|1[0-2])[-_. ]?(0[1-9]|[12]\d|3[01])(?!\d)/);
  if (m) { const dia = diaValido(+m[1], +m[2], +m[3]); if (dia) return dia; }
  m = texto.match(/(?<!\d)(\d{1,2})[-_./ ](\d{1,2})[-_./ ](20\d{2}|\d{2})(?!\d)/);
  return m ? diaValido(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]) : null;
}

// "Ceia dezembro 2025" ou só "Ceia 2025" (o ano precisa estar inteiro).
function mesOuAnoNoTexto(texto: string): { ano: number; mes: number | null } | null {
  const limpo = semAcento(texto);
  const ano = Number(limpo.match(/(?<!\d)(20[12]\d)(?!\d)/)?.[1]);
  if (!ano || ano < 2014 || ano > new Date().getUTCFullYear() + 1) return null;
  const mes = MESES.findIndex(m => new RegExp(`(?<![a-z])${m}(?![a-z])`).test(limpo.replace(/(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/g, x => x.slice(0, 3))));
  return { ano, mes: mes >= 0 ? mes + 1 : null };
}

// O dia em que a foto foi tirada: o da câmera ou o do nome do arquivo. Null quando não dá para saber.
function diaDoArquivo(f: Record<string, any>): string | null {
  const m = String(f.imageMediaMetadata?.time || "").match(/^(\d{4})[:-](\d{2})[:-](\d{2})/);
  return (m && diaValido(+m[1], +m[2], +m[3])) || diaNoTexto(String(f.name || ""));
}

async function montarIndice(): Promise<Indice> {
  const pastas = await arvore(true);
  const r = await raiz();
  const conta = new Map([...pastas.keys()].map(id => [id, { fotos: 0, videos: 0, dias: [] as string[], capaId: null as string | null, nota: "" }]));
  const ids = [...pastas.keys()];
  const grupos: string[][] = [];
  for (let i = 0; i < ids.length; i += 40) grupos.push(ids.slice(i, i + 40));
  const lerGrupo = async (grupo: string[]) => {
    const filtro = grupo.map(id => `'${id}' in parents`).join(" or ");
    let pageToken = "";
    do {
      const dados = await driveJson(`/files?q=${q(`(${filtro}) and ${MEDIA_QUERY} and trashed=false`)}&fields=nextPageToken,files(id,name,mimeType,createdTime,parents,imageMediaMetadata(width,height,rotation,time))&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
      for (const f of dados.files || []) {
        const c = conta.get((f.parents || []).find((p: string) => conta.has(p)) || "");
        if (!c) continue;
        const foto = String(f.mimeType).startsWith("image/");
        if (foto) c.fotos += 1; else c.videos += 1;
        const dia = diaDoArquivo(f);
        if (dia) c.dias.push(dia);
        // capa: foto antes de vídeo, deitada antes de em pé, e a mais recente
        const info = f.imageMediaMetadata || {};
        const deitada = (info.width > info.height) !== ((info.rotation || 0) % 2 === 1);
        const nota = `${foto ? 1 : 0}${foto && deitada ? 1 : 0}${dia || "0000-00-00"}${f.createdTime}`;
        if (nota > c.nota) { c.nota = nota; c.capaId = f.id; }
      }
      pageToken = dados.nextPageToken || "";
    } while (pageToken);
  };
  for (let i = 0; i < grupos.length; i += 8) await Promise.all(grupos.slice(i, i + 8).map(lerGrupo));
  const indice: Indice = {
    raizId: r.id,
    em: Date.now(),
    pastas: [...pastas.values()].map(p => {
      const c = conta.get(p.id)!;
      const dias = c.dias.sort(); // o dia do meio: uma ou outra foto com data errada não atrapalha
      return { ...p, fotos: c.fotos, videos: c.videos, data: dias[Math.floor(dias.length / 2)] || null, capaId: c.capaId };
    }),
  };
  const { error } = await db.from("acervo_cache").upsert({ chave: "indice", dados: indice, atualizado_em: new Date().toISOString() });
  if (error) console.error("Índice não guardado (rode o 046_acervo_rapido.sql):", error.message);
  return indice;
}

type Arrumacao = { pasta_id: string; nome: string | null; capa_id: string | null; data: string | null; tipo: string | null; oculta: boolean };

async function lerArrumacao(): Promise<Map<string, Arrumacao>> {
  const { data } = await db.from("acervo_pastas").select("pasta_id, nome, capa_id, data, tipo, oculta");
  return new Map(((data || []) as Arrumacao[]).map(a => [a.pasta_id, a]));
}

// A pasta está escondida, ou está dentro de uma escondida?
function escondida(pastas: Map<string, Pasta>, arrumacao: Map<string, Arrumacao>, id: string) {
  for (let atual = pastas.get(id); atual; atual = atual.paiId ? pastas.get(atual.paiId) : undefined) if (arrumacao.get(atual.id)?.oculta) return true;
  return false;
}

// Todas as pastas de uma vez, com a arrumação do Hub por cima. A tela monta álbuns, anos e caminhos a partir daqui.
async function pastasDoAcervo(membro: Membro, atualizar: boolean) {
  const r = await raiz();
  const [guardado, arrumacao] = await Promise.all([lerIndice(r.id), lerArrumacao()]);
  const recente = guardado && Date.now() - guardado.em < 5_000;
  const indice = !guardado || (atualizar && !recente) ? await montarIndice() : guardado;
  const mapa = new Map(indice.pastas.map(p => [p.id, p as Pasta]));
  const cuida = cuidaDoAcervo(membro);
  return {
    raizId: r.id,
    velho: Date.now() - indice.em > INDICE_VELHO,
    podeArrumar: cuida,
    pastas: indice.pastas.filter(p => cuida || !escondida(mapa, arrumacao, p.id)).map(p => {
      const a = arrumacao.get(p.id);
      const noNome = diaNoTexto(p.nome);
      const mesAno = mesOuAnoNoTexto(p.nome);
      // o nome da pasta manda; as fotos completam o dia quando concordam com o nome
      const concorda = !mesAno || (p.data?.startsWith(String(mesAno.ano)) && (!mesAno.mes || Number(p.data.slice(5, 7)) === mesAno.mes));
      const dataAuto = noNome || (concorda ? p.data : mesAno?.mes ? `${mesAno.ano}-${String(mesAno.mes).padStart(2, "0")}` : null);
      return {
        id: p.id, paiId: p.paiId, criadoEm: p.criadoEm, fotos: p.fotos, videos: p.videos,
        nomeDrive: p.nome, nome: a?.nome || p.nome,
        dataAuto, data: a?.data || dataAuto, ano: a?.data ? null : mesAno?.ano || null,
        capaAuto: p.capaId, capaId: a?.capa_id || p.capaId,
        tipo: a?.tipo || null, oculta: !!a?.oculta,
      };
    }),
  };
}

const TIPOS = ["Ceia de Natal", "Café de Rua", "Sopão da Noite", "Saúde", "Jurídico", "Orfanato", "Lar de Idosos", "Autismo", "Arrecadação", "Educacional", "Outro", "Logos e materiais"];

// Arruma uma pasta só no Hub. Campo vazio volta a ser o do Drive.
async function editarPasta(membro: Membro, id: string, mudancas: Record<string, unknown>) {
  if (!cuidaDoAcervo(membro)) throw new Falha("Só o Marketing arruma o acervo.", 403);
  const { pasta } = await conferirPasta(String(id || ""));
  if (!pasta.paiId) throw new Falha("A pasta principal não muda por aqui.");
  const novo: Record<string, unknown> = {};
  if ("nome" in mudancas) {
    const nome = String(mudancas.nome || "").trim();
    if (nome && (nome.length < 2 || nome.length > 120)) throw new Falha("O nome precisa ter de 2 a 120 letras.");
    novo.nome = nome && nome !== pasta.nome ? nome : null;
  }
  if ("data" in mudancas) {
    const texto = String(mudancas.data || "");
    const m = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const dia = m && diaValido(+m[1], +m[2], +m[3]);
    if (texto && !dia) throw new Falha("Confira a data: ela não pode ser antes de 2014 nem no futuro.");
    novo.data = dia || null;
  }
  if ("tipo" in mudancas) {
    if (mudancas.tipo && !TIPOS.includes(String(mudancas.tipo))) throw new Falha("Tipo de ação desconhecido.");
    novo.tipo = mudancas.tipo || null;
  }
  if ("oculta" in mudancas) novo.oculta = mudancas.oculta === true;
  if ("capaId" in mudancas) {
    if (mudancas.capaId) await conferirArquivo(String(mudancas.capaId));
    novo.capa_id = mudancas.capaId || null;
  }
  if (!Object.keys(novo).length) throw new Falha("Nada para mudar.");
  const { error } = await db.from("acervo_pastas").upsert({ pasta_id: pasta.id, ...novo, mudou_em: new Date().toISOString(), mudou_por: membro.email });
  if (error) { console.error(error); throw new Falha("Não foi possível salvar. O banco pode estar desatualizado: rode o 046_acervo_rapido.sql.", 500); }
  return { ok: true };
}

// ── Miniaturas em lote ───────────────────────────────────────────────────────
// O endereço da miniatura no Google vai para a tela cifrado, junto com a lista já conferida. Na volta, a função
// não precisa perguntar de novo ao Drive de quem é a foto. Vale duas horas; depois disso, confere tudo outra vez.
let chaveMini: Promise<CryptoKey> | null = null;
const lerChave = () => (chaveMini ||= crypto.subtle.digest("SHA-256", new TextEncoder().encode(`acervo-miniatura:${SERVICE_KEY}`))
  .then(k => crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt", "decrypt"])));

async function selar(id: string, link: string | undefined): Promise<string | null> {
  if (!link) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifra = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await lerChave(), new TextEncoder().encode(JSON.stringify([id, link, Date.now() + 7200_000]))));
  return btoa(String.fromCharCode(...iv, ...cifra));
}

async function abrirSelo(id: string, selo: unknown): Promise<string | null> {
  if (typeof selo !== "string" || !selo) return null;
  try {
    const bytes = Uint8Array.from(atob(selo), c => c.charCodeAt(0));
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await lerChave(), bytes.slice(12));
    const [dono, link, vence] = JSON.parse(new TextDecoder().decode(claro));
    return dono === id && vence > Date.now() ? link : null;
  } catch { return null; }
}

const noTamanho = (link: string, lado: number) => link.replace(/=s\d+(-[a-z]+)?$/, `=s${lado}`);

// Vazio = o arquivo não tem prévia. Null = o Google falhou agora: a tela pode pedir de novo.
async function bytesDaMiniatura(id: string, selo: unknown, lado: number): Promise<Uint8Array | null> {
  let falhouAgora = false;
  const buscarEm = async (link: string) => {
    const resposta = await driveInsistente(noTamanho(link, lado));
    if (resposta.ok) return new Uint8Array(await resposta.arrayBuffer());
    if (passageiro(resposta.status)) falhouAgora = true;
    await resposta.body?.cancel();
    return null;
  };
  const direto = await abrirSelo(id, selo);
  if (direto) { const bytes = await buscarEm(direto); if (bytes) return bytes; }
  const arquivo = await conferirArquivo(id);
  if (arquivo.thumbnailLink) { const bytes = await buscarEm(String(arquivo.thumbnailLink)); if (bytes) return bytes; }
  // sem miniatura no Google (foto recém-enviada): manda o arquivo, se for leve
  if (String(arquivo.mimeType).startsWith("image/") && Number(arquivo.size) < 3_000_000) {
    const resposta = await driveInsistente(`/files/${arquivo.id}?alt=media`);
    if (resposta.ok) return new Uint8Array(await resposta.arrayBuffer());
    if (passageiro(resposta.status)) falhouAgora = true;
    await resposta.body?.cancel();
  }
  return falhouAgora ? null : new Uint8Array();
}

// Várias miniaturas numa resposta só, na ordem em que ficam prontas.
// Cada uma: posição no pedido (4 bytes), tamanho (4 bytes) e a imagem. Tamanho zero = sem prévia.
// A que falhou por enquanto fica de fora, e a tela pede de novo. Seis por vez, para o Google não recusar.
function miniaturas(itens: unknown, tamanho: number) {
  if (!Array.isArray(itens) || !itens.length || itens.length > 24) throw new Falha("Pedido de miniaturas inválido.");
  const lado = Math.min(2000, Math.max(120, Number(tamanho) || 400));
  const corpo = new ReadableStream<Uint8Array>({
    async start(saida) {
      let proximo = 0;
      const mandar = async (item: any, i: number) => {
        const bytes = await bytesDaMiniatura(String(item?.id || ""), item?.m, lado)
          .catch(erro => (erro instanceof Falha && erro.status < 500 ? new Uint8Array() : null));
        if (!bytes) return;
        const cabeca = new Uint8Array(8);
        new DataView(cabeca.buffer).setUint32(0, i);
        new DataView(cabeca.buffer).setUint32(4, bytes.length);
        const quadro = new Uint8Array(8 + bytes.length);
        quadro.set(cabeca);
        quadro.set(bytes, 8);
        try { saida.enqueue(quadro); } catch { /* a tela fechou */ }
      };
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (proximo < itens.length) { const i = proximo; proximo += 1; await mandar(itens[i], i); }
      }));
      try { saida.close(); } catch { /* a tela fechou */ }
    },
  });
  return new Response(corpo, { headers: { ...CORS, "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
}

const raizDe = (pastas: Map<string, Pasta>) => [...pastas.values()].find(p => !p.paiId)!.id;

const filhas = (pastas: Map<string, Pasta>, id: string) =>
  [...pastas.values()].filter(p => p.paiId === id).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));

function descendentes(pastas: Map<string, Pasta>, id: string) {
  const ids = [id];
  for (let i = 0; i < ids.length; i += 1) for (const p of pastas.values()) if (p.paiId === ids[i]) ids.push(p.id);
  return ids;
}

// Caminho da pasta principal até a pasta, sem a principal: [2.FOTOS, Café de Rua]
function caminhoAte(pastas: Map<string, Pasta>, id: string) {
  const trilha: Array<{ id: string; nome: string }> = [];
  let atual = pastas.get(id);
  while (atual && atual.paiId) {
    trilha.unshift({ id: atual.id, nome: atual.nome });
    atual = pastas.get(atual.paiId);
  }
  return trilha;
}

// Álbuns do primeiro nível = subpastas da pasta principal.
async function listarAlbuns(forcar = false) {
  const pastas = await arvore(forcar);
  return filhas(pastas, raizDe(pastas)).map(({ id, nome, criadoEm }) => ({ id, nome, criadoEm }));
}

// Uma pasta só é aceita se fizer parte do acervo. Se não achar, relê a árvore uma vez (pode ser pasta nova).
async function conferirPasta(id: string) {
  let pastas = await arvore();
  if (!pastas.has(id)) pastas = await arvore(true);
  const pasta = pastas.get(id);
  if (!pasta) throw new Falha("Pasta não encontrada no acervo.", 404);
  return { pasta, pastas };
}

// Um arquivo só é entregue se for foto ou vídeo e estiver dentro da pasta principal (em qualquer subpasta): o resto do Drive da AEF fica fechado.
async function conferirArquivo(id: string) {
  const arquivo = await driveJson(`/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,parents,thumbnailLink,webViewLink,trashed`);
  if (arquivo.trashed) throw new Falha("Este arquivo foi apagado no Drive.", 404);
  if (!/^(image|video)\//.test(String(arquivo.mimeType))) throw new Falha("O acervo só mostra fotos e vídeos.", 403);
  const pais: string[] = arquivo.parents || [];
  let pastas = await arvore();
  if (!pais.some(p => pastas.has(p))) {
    pastas = await arvore(true);
    if (!pais.some(p => pastas.has(p))) throw new Falha("Arquivo fora do acervo.", 403);
  }
  return arquivo;
}

async function conferirAlbum(id: string) {
  const { pasta } = await conferirPasta(id);
  return { id: pasta.id, nome: pasta.nome, criadoEm: pasta.criadoEm };
}

// Capa e resumo de uma pasta: a foto mais recente dela ou de qualquer subpasta (ou um vídeo, se só houver vídeos).
// Pastas sem foto nem vídeo em lugar nenhum ficam fora do acervo.
async function resumoPasta(pastas: Map<string, Pasta>, id: string) {
  const ids = descendentes(pastas, id).slice(0, 40);
  const filtro = ids.map(p => `'${p}' in parents`).join(" or ");
  const subpastas = filhas(pastas, id).length;
  const foto = await driveJson(`/files?q=${q(`(${filtro}) and mimeType contains 'image/' and trashed=false`)}&fields=files(id)&orderBy=createdTime desc&pageSize=1`).catch(() => null);
  if (foto?.files?.[0]?.id) return { capaId: foto.files[0].id, temMidia: true, subpastas };
  const video = await driveJson(`/files?q=${q(`(${filtro}) and mimeType contains 'video/' and trashed=false`)}&fields=files(id)&orderBy=createdTime desc&pageSize=1`).catch(() => null);
  return { capaId: video?.files?.[0]?.id || null, temMidia: !!video?.files?.length, subpastas };
}

// Só as pastas que têm foto ou vídeo (nelas ou em alguma subpasta) aparecem no acervo.
async function comResumo(pastas: Map<string, Pasta>, lista: Pasta[]) {
  const resumos = await Promise.all(lista.map(async p => ({ id: p.id, nome: p.nome, criadoEm: p.criadoEm, ...(await resumoPasta(pastas, p.id)) })));
  return resumos.filter(r => r.temMidia).map(({ temMidia: _, ...r }) => r);
}

function formatarArquivo(f: Record<string, any>) {
  return {
    id: f.id,
    nome: f.name,
    tipo: String(f.mimeType || "").startsWith("video/") ? "video" : "foto",
    mime: f.mimeType,
    tamanho: f.size ? Number(f.size) : null,
    criadoEm: f.imageMediaMetadata?.time || f.createdTime,
    dia: diaDoArquivo(f),
    largura: f.imageMediaMetadata?.width || null,
    altura: f.imageMediaMetadata?.height || null,
    link: f.webViewLink,
    temMiniatura: !!f.thumbnailLink,
  };
}

const comSelo = (lista: Record<string, any>[]) =>
  Promise.all(lista.map(async f => ({ ...formatarArquivo(f), m: await selar(f.id, f.thumbnailLink) })));

const CAMPOS_ARQUIVO = "id,name,mimeType,size,createdTime,imageMediaMetadata(width,height,time),thumbnailLink,webViewLink";

// ── Ações pedidas pelo Hub ───────────────────────────────────────────────────
async function status(membro: Membro) {
  const conexao = await lerConexao();
  return {
    configurado: !!(CLIENT_ID && CLIENT_SECRET),
    conectado: !!conexao?.refresh_token,
    conta: conexao?.conta_email || null,
    raiz: conexao?.pasta_raiz_id ? { id: conexao.pasta_raiz_id, nome: conexao.pasta_raiz_nome } : null,
    podeConfigurar: configura(membro),
    podeImportar: cuidaDoAcervo(membro),
  };
}

async function conectar(membro: Membro) {
  if (!configura(membro)) throw new Falha("Só o Super Admin conecta o Drive.", 403);
  if (!CLIENT_ID || !CLIENT_SECRET || !HUB_URL) throw new Falha("Faltam os segredos GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e HUB_URL no Supabase.", 500);
  const estado = crypto.randomUUID();
  await db.from("acervo_drive_pedidos").delete().lt("criado_em", new Date(Date.now() - 3600_000).toISOString());
  const { error } = await db.from("acervo_drive_pedidos").insert({ estado, membro_email: membro.email });
  if (error) throw new Falha("O banco está desatualizado: rode o 019_acervo_drive.sql.", 500);
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state: estado,
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` };
}

async function desconectar(membro: Membro) {
  if (!configura(membro)) throw new Falha("Só o Super Admin desconecta o Drive.", 403);
  const conexao = await lerConexao();
  if (conexao?.refresh_token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(conexao.refresh_token)}`, { method: "POST" }).catch(() => {});
  }
  await db.from("acervo_drive").update({ refresh_token: null, conta_email: null, conectado_em: null, conectado_por: null }).eq("id", 1);
  tokenCache = null;
  arvoreCache = null;
  raizCache = null;
  return { ok: true };
}

async function definirRaiz(membro: Membro, link: string) {
  if (!configura(membro)) throw new Falha("Só o Super Admin escolhe a pasta principal.", 403);
  const id = idDoLink(link);
  let pasta;
  try {
    pasta = await driveJson(`/files/${id}?fields=id,name,mimeType,trashed`);
  } catch {
    throw new Falha("Não encontrei essa pasta no Drive da AEF. Confira o link.");
  }
  if (pasta.mimeType !== FOLDER || pasta.trashed) throw new Falha("Esse link não é de uma pasta.");
  await db.from("acervo_drive").update({ pasta_raiz_id: pasta.id, pasta_raiz_nome: pasta.name }).eq("id", 1);
  arvoreCache = null;
  raizCache = null;
  return { raiz: { id: pasta.id, nome: pasta.name } };
}

async function albuns() {
  const pastas = await arvore(true);
  return { albuns: await comResumo(pastas, filhas(pastas, raizDe(pastas))) };
}

// Conteúdo de uma pasta: fotos e vídeos (em páginas) e, na primeira página, as subpastas com foto e o caminho.
async function arquivos(albumId: string, pageToken?: string, soArquivos = false) {
  const { pasta, pastas } = await conferirPasta(albumId);
  const dados = await driveJson(`/files?q=${q(`'${pasta.id}' in parents and ${MEDIA_QUERY} and trashed=false`)}&fields=nextPageToken,files(${CAMPOS_ARQUIVO})&orderBy=createdTime desc&pageSize=${soArquivos ? 300 : 120}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
  const resposta: Record<string, unknown> = { arquivos: await comSelo(dados.files || []), proxima: dados.nextPageToken || null };
  if (!pageToken && !soArquivos) { // versões antigas do Hub ainda abertas em algum celular
    resposta.subpastas = await comResumo(pastas, filhas(pastas, pasta.id));
    resposta.caminho = caminhoAte(pastas, pasta.id);
  }
  return resposta;
}

// As fotos de várias pastas numa lista só (as logos ficam uma em cada pasta no Drive).
async function arquivosDeVarias(lista: unknown[]) {
  if (!lista.length || lista.length > 60) throw new Falha("Pedido de pastas inválido.");
  const [pastas, arrumacao] = await Promise.all([arvore(), lerArrumacao()]);
  const ids = lista.map(String).filter(id => pastas.has(id));
  const grupos: string[][] = [];
  for (let i = 0; i < ids.length; i += 30) grupos.push(ids.slice(i, i + 30));
  const achados = (await Promise.all(grupos.map(async grupo => {
    const itens: Record<string, any>[] = [];
    let pageToken = "";
    do {
      const dados = await driveJson(`/files?q=${q(`(${grupo.map(id => `'${id}' in parents`).join(" or ")}) and ${MEDIA_QUERY} and trashed=false`)}&fields=nextPageToken,files(${CAMPOS_ARQUIVO},parents)&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
      itens.push(...(dados.files || []));
      pageToken = dados.nextPageToken || "";
    } while (pageToken && itens.length < 2000);
    return itens;
  }))).flat();
  return {
    arquivos: (await comSelo(achados)).map((arquivo, i) => {
      const pasta = pastas.get((achados[i].parents || []).find((p: string) => pastas.has(p)))!;
      return { ...arquivo, album: arrumacao.get(pasta.id)?.nome || pasta.nome, albumId: pasta.id };
    }),
    proxima: null,
  };
}

async function buscar(termo: string) {
  const texto = (termo || "").trim();
  if (texto.length < 2) return { arquivos: [] };
  const [pastas, arrumacao] = await Promise.all([arvore(), lerArrumacao()]);
  const ids = [...pastas.keys()].filter(id => !escondida(pastas, arrumacao, id));
  const resultados: Record<string, any>[] = [];
  // o Drive aceita consultas de tamanho limitado: busca em grupos de 40 pastas, 8 grupos por vez
  for (let i = 0; i < ids.length && resultados.length < 100; i += 320) {
    const grupos: string[][] = [];
    for (let j = i; j < Math.min(ids.length, i + 320); j += 40) grupos.push(ids.slice(j, j + 40));
    const partes = await Promise.all(grupos.map(grupo => {
      const filtro = grupo.map(id => `'${id}' in parents`).join(" or ");
      return driveJson(`/files?q=${q(`name contains '${aspas(texto)}' and ${MEDIA_QUERY} and trashed=false and (${filtro})`)}&fields=files(${CAMPOS_ARQUIVO},parents)&pageSize=100`)
        .then(d => d.files || []).catch(() => []);
    }));
    for (const parte of partes) resultados.push(...parte);
  }
  const pastaDe = (pais: string[] = []) => pastas.get(pais.find(p => pastas.has(p)) || "") || null;
  return {
    arquivos: (await comSelo(resultados.slice(0, 100))).map((arquivo, i) => {
      const pasta = pastaDe(resultados[i].parents);
      return { ...arquivo, album: pasta?.paiId ? arrumacao.get(pasta.id)?.nome || pasta.nome : null, albumId: pasta?.id || raizDe(pastas) };
    }),
  };
}

// Importa uma pasta pessoal em partes: cada chamada copia até 15 arquivos e diz quantos faltam.
async function importar(membro: Membro, link: string, nomeAlbum: string, albumId?: string) {
  if (!cuidaDoAcervo(membro)) throw new Falha("Seu perfil não pode importar para o acervo.", 403);
  const { id: raizId } = await raiz();
  const origemId = idDoLink(link);
  let origem;
  try {
    origem = await driveJson(`/files/${origemId}?fields=id,name,mimeType,trashed`);
  } catch {
    const conexao = await lerConexao();
    throw new Falha(`Não consegui abrir essa pasta. Compartilhe a pasta com ${conexao?.conta_email || "o e-mail do Drive da AEF"} e tente de novo.`);
  }
  if (origem.mimeType !== FOLDER) throw new Falha("Esse link não é de uma pasta.");

  // álbum de destino: o escolhido, ou um novo com o nome informado
  let destino = albumId ? await conferirAlbum(albumId) : null;
  if (!destino) {
    const nome = (nomeAlbum || origem.name || "").trim();
    if (!nome) throw new Falha("Dê um nome ao álbum.");
    const lista = await listarAlbuns(true);
    destino = lista.find(a => a.nome.toLowerCase() === nome.toLowerCase()) || null;
    if (!destino) {
      const criada = await driveJson(`/files?fields=id,name,createdTime`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nome, mimeType: FOLDER, parents: [raizId] }),
      });
      destino = { id: criada.id, nome: criada.name, criadoEm: criada.createdTime };
      arvoreCache = null;
    }
  }

  const listarTodos = async (pastaId: string, campos: string) => {
    const todos: Record<string, any>[] = [];
    let pageToken = "";
    do {
      const dados = await driveJson(`/files?q=${q(`'${pastaId}' in parents and ${MEDIA_QUERY} and trashed=false`)}&fields=nextPageToken,files(${campos})&pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ""}`);
      todos.push(...(dados.files || []));
      pageToken = dados.nextPageToken || "";
    } while (pageToken);
    return todos;
  };

  const [daOrigem, noDestino] = await Promise.all([
    listarTodos(origemId, "id,name"),
    listarTodos(destino.id, "name"),
  ]);
  const jaTem = new Set(noDestino.map(f => f.name));
  const faltando = daOrigem.filter(f => !jaTem.has(f.name));
  const lote = faltando.slice(0, 15);
  const falhas: string[] = [];
  for (let i = 0; i < lote.length; i += 5) {
    await Promise.all(lote.slice(i, i + 5).map(async f => {
      const resposta = await drive(`/files/${f.id}/copy?fields=id`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: f.name, parents: [destino!.id] }),
      });
      if (!resposta.ok) falhas.push(f.name);
      await resposta.body?.cancel();
    }));
  }
  const copiados = lote.length - falhas.length;
  return {
    album: destino,
    total: daOrigem.length,
    jaNoAcervo: daOrigem.length - faltando.length + copiados,
    faltam: faltando.length - copiados,
    falhas,
  };
}

// Salva no álbum a versão protegida (rostos cobertos) feita no Hub.
async function salvarProtegida(membro: Membro, albumId: string, nome: string, base64: string) {
  if (!cuidaDoAcervo(membro)) throw new Falha("Seu perfil não pode salvar no acervo.", 403);
  await conferirPasta(albumId);
  const bytes = Uint8Array.from(atob(base64.replace(/^data:[^,]+,/, "")), c => c.charCodeAt(0));
  if (bytes.length > 15 * 1024 * 1024) throw new Falha("A imagem ficou grande demais para salvar.");
  const limite = `aef${crypto.randomUUID().replace(/-/g, "")}`;
  const meta = JSON.stringify({
    name: (nome || "foto-protegida.jpg").slice(0, 200),
    parents: [albumId],
    description: `Versão protegida feita no AEF Hub por ${membro.nome}.`,
  });
  const inicio = new TextEncoder().encode(`--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${limite}\r\nContent-Type: image/jpeg\r\n\r\n`);
  const fim = new TextEncoder().encode(`\r\n--${limite}--`);
  const corpo = new Uint8Array(inicio.length + bytes.length + fim.length);
  corpo.set(inicio, 0);
  corpo.set(bytes, inicio.length);
  corpo.set(fim, inicio.length + bytes.length);
  const criado = await driveJson(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${CAMPOS_ARQUIVO}`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${limite}` },
    body: corpo,
  });
  return { arquivo: formatarArquivo(criado) };
}

// Imagem para a tela: a miniatura do Google no tamanho pedido (leve), ou o arquivo se não houver miniatura.
async function imagem(id: string, tamanho: number) {
  const arquivo = await conferirArquivo(id);
  const lado = Math.min(2000, Math.max(120, tamanho || 480));
  let resposta: Response | null = null;
  if (arquivo.thumbnailLink) {
    const url = String(arquivo.thumbnailLink).replace(/=s\d+(-[a-z]+)?$/, `=s${lado}`);
    resposta = await drive(url);
    if (!resposta.ok) { await resposta.body?.cancel(); resposta = null; }
  }
  if (!resposta && String(arquivo.mimeType).startsWith("image/")) resposta = await drive(`/files/${arquivo.id}?alt=media`);
  if (!resposta || !resposta.ok) throw new Falha("Sem prévia para este arquivo.", 404);
  return new Response(resposta.body, {
    headers: { ...CORS, "Content-Type": resposta.headers.get("Content-Type") || "image/jpeg", "Cache-Control": "private, max-age=3600" },
  });
}

// Arquivo original, para baixar.
async function original(id: string) {
  const arquivo = await conferirArquivo(id);
  const resposta = await driveInsistente(`/files/${arquivo.id}?alt=media`);
  if (!resposta.ok) {
    console.error("Download recusado pelo Google:", resposta.status, (await resposta.text().catch(() => "")).slice(0, 300));
    throw new Falha("O Google não liberou este arquivo agora. Tente de novo ou toque em \"Abrir no Drive\".", 502);
  }
  const nome = encodeURIComponent(arquivo.name || "arquivo");
  return new Response(resposta.body, {
    headers: {
      ...CORS,
      "Content-Type": arquivo.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${nome}`,
      ...(arquivo.size ? { "Content-Length": String(arquivo.size) } : {}),
    },
  });
}

// ── Volta do Google depois do "Permitir" ─────────────────────────────────────
async function callback(url: URL) {
  const voltar = (resultado: string) => HUB_URL
    ? Response.redirect(`${HUB_URL}?acervo=${resultado}`, 302)
    : new Response(`Acervo: ${resultado}. Volte ao AEF Hub. (Falta o segredo HUB_URL no Supabase.)`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const estado = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  if (url.searchParams.get("error") || !code || !estado) return voltar("cancelado");

  const { data: pedido } = await db.from("acervo_drive_pedidos").select("estado, membro_email, criado_em").eq("estado", estado).maybeSingle();
  await db.from("acervo_drive_pedidos").delete().eq("estado", estado);
  if (!pedido || Date.now() - new Date(pedido.criado_em).getTime() > 15 * 60_000) return voltar("expirado");

  const resposta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI, grant_type: "authorization_code" }),
  });
  const dados = await resposta.json();
  if (!resposta.ok || !dados.refresh_token) return voltar("erro");
  if (!String(dados.scope || "").includes("auth/drive")) return voltar("sem-drive");

  let conta: string | null = null;
  try {
    const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${dados.access_token}` } }).then(r => r.json());
    conta = info?.email || null;
  } catch { /* o e-mail é só informativo */ }

  const { error } = await db.from("acervo_drive").upsert({
    id: 1,
    refresh_token: dados.refresh_token,
    conta_email: conta,
    conectado_em: new Date().toISOString(),
    conectado_por: pedido.membro_email,
  });
  if (error) return voltar("erro");
  tokenCache = { token: dados.access_token, vence: Date.now() + (dados.expires_in || 3600) * 1000 };
  arvoreCache = null;
  raizCache = null;
  return voltar("conectado");
}

// ── Entrada ──────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  const caminho = url.pathname.replace(/\/+$/, "");
  try {
    if (caminho.endsWith("/callback")) return await callback(url);

    const membro = await membroDoPedido(req);
    if (!veAcervo(membro)) throw new Falha("Seu perfil não tem acesso ao acervo.", 403);

    if (req.method === "GET" && caminho.endsWith("/imagem")) {
      return await imagem(url.searchParams.get("id") || "", Number(url.searchParams.get("s")));
    }
    if (req.method === "GET" && caminho.endsWith("/original")) {
      return await original(url.searchParams.get("id") || "");
    }
    if (req.method !== "POST") throw new Falha("Pedido inválido.", 405);

    const corpo = await req.json().catch(() => ({}));
    switch (corpo.acao) {
      case "status": return json(await status(membro));
      case "conectar": return json(await conectar(membro));
      case "desconectar": return json(await desconectar(membro));
      case "definir_raiz": return json(await definirRaiz(membro, corpo.link));
      case "albuns": return json(await albuns());
      case "arquivos": return json(Array.isArray(corpo.albumIds) ? await arquivosDeVarias(corpo.albumIds) : await arquivos(corpo.albumId, corpo.proxima, corpo.soArquivos === true));
      case "pastas": return json(await pastasDoAcervo(membro, corpo.atualizar === true));
      case "editar_pasta": return json(await editarPasta(membro, corpo.pastaId, corpo.mudancas || {}));
      case "miniaturas": return miniaturas(corpo.itens, corpo.s);
      case "buscar": return json(await buscar(corpo.termo));
      case "importar": return json(await importar(membro, corpo.link, corpo.nomeAlbum, corpo.albumId));
      case "salvar_protegida": return json(await salvarProtegida(membro, corpo.albumId, corpo.nome, corpo.imagem));
      default: throw new Falha("Ação desconhecida.", 400);
    }
  } catch (erro) {
    const status = erro instanceof Falha ? erro.status : 500;
    const mensagem = erro instanceof Falha ? erro.message : "Erro inesperado no acervo.";
    if (!(erro instanceof Falha)) console.error(erro);
    return json({ erro: mensagem }, status);
  }
});
