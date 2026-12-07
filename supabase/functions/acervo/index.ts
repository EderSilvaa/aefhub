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

const veAcervo = (m: Membro) => m.perfil === "super_admin" || (m.modulos || []).includes("marketing");
const cuidaDoAcervo = veAcervo; // quem tem o Marketing importa e salva versões protegidas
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

async function driveJson(path: string, init: RequestInit = {}) {
  const resposta = await drive(path, init);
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

async function raiz(): Promise<{ id: string; nome: string }> {
  const conexao = await lerConexao();
  if (!conexao?.refresh_token) throw new Falha("O Drive da AEF ainda não foi conectado.", 409);
  if (!conexao.pasta_raiz_id) throw new Falha("Falta escolher a pasta principal do acervo.", 409);
  return { id: conexao.pasta_raiz_id, nome: conexao.pasta_raiz_nome || "Acervo" };
}

// Álbuns = subpastas da pasta principal. Guardados por um minuto para não repetir a consulta a cada foto.
let albunsCache: { raizId: string; lista: Array<{ id: string; nome: string; criadoEm: string }>; vence: number } | null = null;

async function listarAlbuns(forcar = false) {
  const { id: raizId } = await raiz();
  if (!forcar && albunsCache && albunsCache.raizId === raizId && albunsCache.vence > Date.now()) return albunsCache.lista;
  const lista: Array<{ id: string; nome: string; criadoEm: string }> = [];
  let pageToken = "";
  do {
    const dados = await driveJson(`/files?q=${q(`'${raizId}' in parents and mimeType='${FOLDER}' and trashed=false`)}&fields=nextPageToken,files(id,name,createdTime)&orderBy=createdTime desc&pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ""}`);
    for (const f of dados.files || []) lista.push({ id: f.id, nome: f.name, criadoEm: f.createdTime });
    pageToken = dados.nextPageToken || "";
  } while (pageToken);
  albunsCache = { raizId, lista, vence: Date.now() + 60_000 };
  return lista;
}

// Uma foto só é entregue se estiver na pasta principal ou num álbum dela: o resto do Drive da AEF fica fechado.
async function conferirArquivo(id: string) {
  const arquivo = await driveJson(`/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,parents,thumbnailLink,webViewLink,trashed`);
  const { id: raizId } = await raiz();
  const pais: string[] = arquivo.parents || [];
  if (arquivo.trashed) throw new Falha("Este arquivo foi apagado no Drive.", 404);
  if (pais.includes(raizId)) return arquivo;
  let albuns = await listarAlbuns();
  if (!pais.some(p => albuns.some(a => a.id === p))) {
    albuns = await listarAlbuns(true);
    if (!pais.some(p => albuns.some(a => a.id === p))) throw new Falha("Arquivo fora do acervo.", 403);
  }
  return arquivo;
}

async function conferirAlbum(id: string) {
  const albuns = await listarAlbuns(true);
  const album = albuns.find(a => a.id === id);
  if (!album) throw new Falha("Álbum não encontrado no acervo.", 404);
  return album;
}

function formatarArquivo(f: Record<string, any>) {
  return {
    id: f.id,
    nome: f.name,
    tipo: String(f.mimeType || "").startsWith("video/") ? "video" : "foto",
    mime: f.mimeType,
    tamanho: f.size ? Number(f.size) : null,
    criadoEm: f.imageMediaMetadata?.time || f.createdTime,
    largura: f.imageMediaMetadata?.width || null,
    altura: f.imageMediaMetadata?.height || null,
    link: f.webViewLink,
    temMiniatura: !!f.thumbnailLink,
  };
}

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
  albunsCache = null;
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
  albunsCache = null;
  return { raiz: { id: pasta.id, nome: pasta.name } };
}

async function albuns() {
  const lista = await listarAlbuns(true);
  // capa de cada álbum: a foto mais recente dele
  const capas = await Promise.all(lista.map(album =>
    driveJson(`/files?q=${q(`'${album.id}' in parents and mimeType contains 'image/' and trashed=false`)}&fields=files(id)&orderBy=createdTime desc&pageSize=1`)
      .then(d => d.files?.[0]?.id || null)
      .catch(() => null)
  ));
  return { albuns: lista.map((album, i) => ({ ...album, capaId: capas[i] })) };
}

async function arquivos(albumId: string, pageToken?: string) {
  const { id: raizId } = await raiz();
  if (albumId !== raizId) await conferirAlbum(albumId);
  const dados = await driveJson(`/files?q=${q(`'${albumId}' in parents and ${MEDIA_QUERY} and trashed=false`)}&fields=nextPageToken,files(${CAMPOS_ARQUIVO})&orderBy=createdTime desc&pageSize=120${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
  return { arquivos: (dados.files || []).map(formatarArquivo), proxima: dados.nextPageToken || null };
}

async function buscar(termo: string) {
  const texto = (termo || "").trim();
  if (texto.length < 2) return { arquivos: [] };
  const lista = await listarAlbuns();
  const { id: raizId } = await raiz();
  const pastas = [raizId, ...lista.map(a => a.id)];
  const resultados: Record<string, any>[] = [];
  // o Drive aceita consultas de tamanho limitado: busca em grupos de 40 pastas
  for (let i = 0; i < pastas.length; i += 40) {
    const grupo = pastas.slice(i, i + 40).map(id => `'${id}' in parents`).join(" or ");
    const dados = await driveJson(`/files?q=${q(`name contains '${aspas(texto)}' and ${MEDIA_QUERY} and trashed=false and (${grupo})`)}&fields=files(${CAMPOS_ARQUIVO},parents)&pageSize=100`);
    resultados.push(...(dados.files || []));
  }
  const albumDe = (pais: string[] = []) => lista.find(a => pais.includes(a.id)) || null;
  return { arquivos: resultados.slice(0, 100).map(f => ({ ...formatarArquivo(f), album: albumDe(f.parents)?.nome || null, albumId: albumDe(f.parents)?.id || raizId })) };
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
      albunsCache = null;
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
  const { id: raizId } = await raiz();
  if (albumId !== raizId) await conferirAlbum(albumId);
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
  const resposta = await drive(`/files/${arquivo.id}?alt=media`);
  if (!resposta.ok) throw new Falha("Não foi possível baixar este arquivo.", 502);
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
  albunsCache = null;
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
      case "arquivos": return json(await arquivos(corpo.albumId, corpo.proxima));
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
