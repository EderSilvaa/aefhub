import { supabase } from "@/lib/supabase";
import { geracaoAtual, guardarMiniatura, lerMiniatura, limparMiniaturas } from "@/data/acervoMiniaturas";
import { ACERVO_MOCK } from "@/data/marketing";
import { montarAcervo, semAcento, semNumero } from "@/lib/acervoPastas";

// Acervo: as fotos ficam só no Google Drive da AEF. O Hub conversa com ele pela função "acervo" do Supabase.
// Sem Supabase (modo demonstração) usa as fotos de exemplo.
export const acervoDemo = !supabase;

const FUNCAO = `${import.meta.env.VITE_SUPABASE_URL || ""}/functions/v1/acervo`;

async function cabecalhos() {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  return {
    Authorization: `Bearer ${token || ""}`,
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || "",
  };
}

async function erroDaResposta(resposta) {
  if (resposta.status === 404 && !resposta.headers.get("content-type")?.includes("json")) {
    return new Error("A função do acervo ainda não foi publicada no Supabase.");
  }
  const dados = await resposta.json().catch(() => ({}));
  const erro = new Error(dados.erro || "Não foi possível falar com o acervo. Tente de novo.");
  erro.status = resposta.status;
  return erro;
}

async function chamar(acao, dados = {}) {
  let resposta;
  try {
    resposta = await fetch(FUNCAO, {
      method: "POST",
      headers: { ...(await cabecalhos()), "Content-Type": "application/json" },
      body: JSON.stringify({ acao, ...dados }),
    });
  } catch {
    throw new Error("Não foi possível abrir o acervo. Confira a internet. Se continuar, a função do acervo pode não estar publicada no Supabase.");
  }
  if (!resposta.ok) throw await erroDaResposta(resposta);
  return resposta.json();
}

// ── Demonstração ────────────────────────────────────────────────────────────
// Imita o Drive: uma pasta de fotos com as ações dentro, um arquivo antigo e uma pasta sem fotos.
// As mudanças feitas na arrumação valem até recarregar a página.
const DEMO_FOTOS = new Map(); // pasta → arquivos
const demoUrlPorId = new Map(ACERVO_MOCK.map(item => [`demo-foto-${item.id}`, item.url]));
const DEMO_PASTAS = (() => {
  const pastas = [{ id: "demo-raiz", paiId: null, nomeDrive: "Acervo AEF", criadoEm: "" }];
  const nova = (id, paiId, nomeDrive, data, fotos, ano = null) => {
    const arquivos = Array.from({ length: fotos }, (_, i) => {
      const fotoId = `demo-foto-${id}-${i + 1}`;
      demoUrlPorId.set(fotoId, `https://picsum.photos/seed/${id}${i}/${i % 4 === 3 ? "300/400" : "400/300"}`);
      const dia = !data || i % 11 === 10 ? null : i < fotos * 0.7 ? data : new Date(new Date(`${data}T12:00:00Z`).getTime() - 86400_000).toISOString().slice(0, 10);
      return { id: fotoId, nome: `IMG_${String(i + 1).padStart(4, "0")}.jpg`, tipo: i === 5 ? "video" : "foto", mime: i === 5 ? "video/mp4" : "image/jpeg", tamanho: null, criadoEm: dia ? `${dia}T${String(8 + (i % 10)).padStart(2, "0")}:15:00` : null, dia, link: null, temMiniatura: true };
    });
    arquivos.forEach(a => { a.demoUrl = demoUrlPorId.get(a.id); });
    DEMO_FOTOS.set(id, arquivos);
    pastas.push({ id, paiId, nomeDrive, criadoEm: `${data || "2026-11-20"}T20:00:00Z`, fotos: arquivos.filter(a => a.tipo === "foto").length, videos: arquivos.filter(a => a.tipo === "video").length, dataAuto: data, ano, capaAuto: arquivos[0]?.id || null });
  };
  nova("fotos", "demo-raiz", "2.FOTOS", null, 0);
  nova("ceia26", "fotos", "CEIA DE NATAL 2026 - FOTOS OFICIAIS", "2026-12-20", 34);
  nova("cestas26", "fotos", "Doação de cestas básicas", "2026-12-21", 12);
  nova("cafe26b", "fotos", "Café de Rua 15.11.2026", "2026-11-15", 18);
  nova("saude26", "fotos", "Ação de Saúde Guamá", "2026-09-19", 14);
  nova("orf26", "fotos", "Visita Orfanato", "2026-08-12", 9);
  nova("sopao26", "fotos", "Sopão da Noite - junho", "2026-06-06", 11);
  nova("arq25", "demo-raiz", "Arquivo 2025", null, 0, 2025);
  nova("ceia25", "arq25", "Ceia 2025", "2025-12-20", 0);
  nova("ceia25d1", "ceia25", "Dia 1", "2025-12-19", 8);
  nova("ceia25d2", "ceia25", "Dia 2", "2025-12-20", 10);
  nova("cafe25", "arq25", "Café de Rua abril", "2025-04-26", 12);
  nova("idosos25", "arq25", "Lar de Idosos", "2025-03-08", 7);
  nova("arq24", "demo-raiz", "Arquivo 2024", null, 0, 2024);
  nova("autismo24", "arq24", "Dia do Autismo", null, 6);
  nova("sopao24", "arq24", "Sopão da Noite", "2024-05-11", 9);
  nova("cafe26a", "fotos", "2026", null, 0, 2026);
  nova("cafe26c", "cafe26a", "Café de rua 30/08", "2024-08-30", 9); // câmera com o ano errado
  nova("logo", "demo-raiz", "1.LOGO", null, 4);
  nova("patro", "demo-raiz", "4.PATROCINIO 2025", null, 0, 2025);
  ["1. PADARIA EXEMPLO", "2. ÓTICA EXEMPLO", "3. GRÁFICA EXEMPLO"].forEach((n, i) => nova(`patro${i}`, "patro", n, null, i + 1));
  nova("corrida", "demo-raiz", "8. CORRIDA 10 ANOS", null, 0);
  nova("corrlogos", "corrida", "1. LOGOS", null, 0);
  ["1. MERCADO EXEMPLO", "2. ACADEMIA EXEMPLO"].forEach((n, i) => nova(`corrl${i}`, "corrlogos", n, null, 1));
  nova("corrarte", "corrida", "2. MATERIAL GRAFICO", null, 7);
  nova("cartinha", "corrida", "Cartinha", null, 1);
  nova("docs", "demo-raiz", "Formulários e cronogramas", null, 0);
  pastas.forEach(p => {
    p.fotos ||= 0; p.videos ||= 0; p.dataAuto ||= null; p.capaAuto ||= null; p.ano ||= null;
    p.nome = p.nomeDrive; p.data = p.dataAuto; p.capaId = p.capaAuto; p.tipo = null; p.oculta = false;
  });
  return pastas;
})();

// ── API usada pela tela ─────────────────────────────────────────────────────
export async function statusAcervo() {
  if (acervoDemo) {
    return { configurado: true, conectado: true, conta: "demonstração", raiz: { id: "demo-raiz", nome: "Acervo AEF" }, podeConfigurar: true, podeImportar: true };
  }
  return chamar("status");
}

export async function conectarDrive() {
  const { url } = await chamar("conectar");
  window.location.assign(url);
}

export const desconectarDrive = () => chamar("desconectar");
export const definirPastaPrincipal = link => chamar("definir_raiz", { link });

// Todas as pastas vêm de uma vez e ficam na memória: abrir pasta, voltar e trocar de ano não espera a internet.
// Se o índice do servidor estiver velho, mostra o que tem e atualiza por trás (onNovo recebe a versão nova).
let bruto = null;
let montado = null;
let atualizando = null;
let recebidoEm = 0;
const paginas = new Map(); // pasta → fotos já listadas
const selos = new Map(); // foto → selo que dispensa nova conferência no servidor

const receber = r => { bruto = r; recebidoEm = Date.now(); montado = { ...montarAcervo(r.pastas, r.raizId), podeArrumar: r.podeArrumar }; return montado; };
const pedirPastas = async atualizar => {
  if (acervoDemo) return receber({ raizId: "demo-raiz", podeArrumar: true, pastas: DEMO_PASTAS });
  const daGeracao = geracaoAtual();
  const r = await chamar("pastas", { atualizar });
  if (daGeracao !== geracaoAtual()) throw new Error("Sessão encerrada.");
  return receber(r);
};

export function atualizarAcervo() {
  atualizando ||= pedirPastas(true).then(r => { paginas.clear(); return r; }).finally(() => { atualizando = null; });
  return atualizando;
}

export async function abrirAcervo(onNovo) {
  const agora = montado || await pedirPastas(false);
  if (bruto?.velho || Date.now() - recebidoEm > 600_000) { bruto.velho = false; atualizarAcervo().then(r => onNovo?.(r)).catch(() => {}); }
  return agora;
}

// Os álbuns para escolher numa lista (importar, capa da inscrição)
export const listarAlbuns = async () => (await abrirAcervo()).albuns.filter(a => !a.oculta);

// As logos ficam uma em cada pasta do Drive: aqui vêm todas juntas, com o nome da pasta em cada uma
async function listarVarias(ids) {
  const arquivos = [];
  if (acervoDemo) ids.forEach(id => { const p = DEMO_PASTAS.find(x => x.id === id); arquivos.push(...(DEMO_FOTOS.get(id) || []).map(a => ({ ...a, album: p.nome, albumId: id }))); });
  else for (let i = 0; i < ids.length; i += 60) arquivos.push(...(await chamar("arquivos", { albumIds: ids.slice(i, i + 60) })).arquivos);
  const ordem = a => semAcento(semNumero(a.album));
  arquivos.sort((a, b) => ids.indexOf(a.albumId) === ids.indexOf(b.albumId) ? a.nome.localeCompare(b.nome) : ordem(a).localeCompare(ordem(b)));
  return { arquivos, proxima: null };
}

export async function listarArquivos(albumId, proxima) {
  const acervo = await abrirAcervo();
  let pagina = !proxima && paginas.get(albumId);
  if (!pagina || Date.now() - pagina.em > 300_000) {
    const junta = acervo.pasta(albumId)?.junta;
    if (junta) pagina = await listarVarias(junta);
    else pagina = acervoDemo ? { arquivos: DEMO_FOTOS.get(albumId) || [], proxima: null } : await chamar("arquivos", { albumId, proxima, soArquivos: true });
    pagina.arquivos.forEach(a => { if (a.m) selos.set(a.id, a.m); });
    pagina.em = Date.now();
    if (!proxima) paginas.set(albumId, pagina);
  }
  return { arquivos: pagina.arquivos, proxima: pagina.proxima, subpastas: (acervo.pasta(albumId)?.subpastas || []).filter(p => !p.oculta), caminho: acervo.caminho(albumId) };
}

// Arruma uma pasta só no Hub (nome, data, tipo, capa, esconder). O Drive continua como está.
export async function arrumarPasta(pastaId, mudancas) {
  if (!acervoDemo) await chamar("editar_pasta", { pastaId, mudancas });
  const p = bruto.pastas.find(x => x.id === pastaId);
  if (p) {
    if ("nome" in mudancas) p.nome = mudancas.nome?.trim() || p.nomeDrive;
    if ("data" in mudancas) p.data = mudancas.data || p.dataAuto;
    if ("tipo" in mudancas) p.tipo = mudancas.tipo || null;
    if ("oculta" in mudancas) p.oculta = mudancas.oculta;
    if ("capaId" in mudancas) p.capaId = mudancas.capaId || p.capaAuto;
  }
  const quando = recebidoEm;
  const novo = receber(bruto);
  recebidoEm = quando; // arrumar não é o mesmo que reler o Drive
  return novo;
}

export async function buscarNoAcervo(termo) {
  if (acervoDemo) {
    const texto = termo.trim().toLowerCase();
    const arquivos = DEMO_PASTAS.flatMap(p => (DEMO_FOTOS.get(p.id) || [])
      .filter(a => a.nome.toLowerCase().includes(texto)).map(a => ({ ...a, album: p.nome, albumId: p.id }))).slice(0, 100);
    return { arquivos };
  }
  const r = await chamar("buscar", { termo });
  r.arquivos.forEach(a => { if (a.m) selos.set(a.id, a.m); });
  return r;
}

export async function importarPasta({ link, nomeAlbum, albumId }) {
  if (acervoDemo) throw new Error("Na demonstração a importação não copia nada. Use o Hub de verdade.");
  return chamar("importar", { link, nomeAlbum, albumId });
}

export async function salvarProtegidaNoDrive({ albumId, nome, imagem }) {
  if (acervoDemo) throw new Error("Na demonstração a foto protegida não vai para o Drive.");
  const r = await chamar("salvar_protegida", { albumId, nome, imagem });
  paginas.delete(albumId);
  return r;
}

// ── Imagens ─────────────────────────────────────────────────────────────────
// As miniaturas pedidas ao mesmo tempo vão juntas num pedido só (com o login do membro) e aparecem conforme chegam.
// As pequenas ficam guardadas neste aparelho até a pessoa sair da conta.
const POR_LOTE = 12;
const LOTES_JUNTOS = 4;
const PEQUENA = 480;
const cacheImagens = new Map();
let fila = [];
let lotesAtivos = 0;
let espera = null;

const tipoDaImagem = b => (b[0] === 0x89 ? "image/png" : b[0] === 0x52 ? "image/webp" : b[0] === 0x47 ? "image/gif" : "image/jpeg");

async function baixarLote(lote, tamanho) {
  const resposta = await fetch(FUNCAO, {
    method: "POST",
    headers: { ...(await cabecalhos()), "Content-Type": "application/json" },
    body: JSON.stringify({ acao: "miniaturas", s: tamanho, itens: lote.map(t => ({ id: t.id, m: selos.get(t.id) })) }),
  });
  if (!resposta.ok) throw await erroDaResposta(resposta);
  const leitor = resposta.body.getReader();
  let resto = new Uint8Array();
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    const junto = new Uint8Array(resto.length + value.length);
    junto.set(resto); junto.set(value, resto.length);
    let pos = 0;
    // cada imagem: posição no pedido (4 bytes), tamanho (4 bytes) e o conteúdo
    while (junto.length - pos >= 8) {
      const cabeca = new DataView(junto.buffer, pos, 8);
      const fim = pos + 8 + cabeca.getUint32(4);
      if (junto.length < fim) break;
      const tarefa = lote[cabeca.getUint32(0)];
      const bytes = junto.slice(pos + 8, fim);
      tarefa.feita = true;
      if (bytes.length) tarefa.resolve(new Blob([bytes], { type: tipoDaImagem(bytes) }));
      else tarefa.reject(new Error("Sem prévia para este arquivo."));
      pos = fim;
    }
    resto = junto.slice(pos);
  }
}

function andarFila() {
  espera = null;
  while (lotesAtivos < LOTES_JUNTOS && fila.length) {
    const { tamanho } = fila[0];
    const lote = [];
    fila = fila.filter(t => (t.tamanho === tamanho && lote.length < POR_LOTE ? (lote.push(t), false) : true));
    lotesAtivos += 1;
    baixarLote(lote, tamanho).catch(erro => erro).then(erro => {
      lotesAtivos -= 1;
      lote.filter(t => !t.feita).forEach(t => {
        if (t.vezes >= 2 || (erro?.status && erro.status < 500)) t.reject(erro || new Error("Sem prévia para este arquivo."));
        else { t.vezes = (t.vezes || 0) + 1; setTimeout(() => { fila.push(t); andarFila(); }, 600 * t.vezes); } // a internet ou o Google falhou: pede de novo
      });
      andarFila();
    });
  }
}

const pedirImagem = (id, tamanho) => new Promise((resolve, reject) => {
  const tarefa = { id, tamanho, resolve, reject };
  if (tamanho > PEQUENA) fila.unshift(tarefa); else fila.push(tarefa); // a foto aberta passa na frente
  espera ||= setTimeout(andarFila, 25);
});

export function urlDaImagem(id, tamanho = 400) {
  if (acervoDemo) return Promise.resolve(demoUrlPorId.get(id) || "");
  const chave = `${id}@${tamanho}`;
  if (!cacheImagens.has(chave)) {
    const daGeracao = geracaoAtual();
    const promessa = (async () => {
      const guardada = tamanho <= PEQUENA ? await lerMiniatura(id, tamanho) : null;
      const blob = guardada || await pedirImagem(id, tamanho);
      if (!guardada && tamanho <= PEQUENA) guardarMiniatura(id, tamanho, blob, daGeracao);
      return URL.createObjectURL(blob);
    })();
    promessa.catch(() => cacheImagens.delete(chave));
    cacheImagens.set(chave, promessa);
  }
  return cacheImagens.get(chave);
}

// Ao sair da conta: nada do acervo fica neste aparelho.
export function esquecerAcervo() {
  bruto = null; montado = null; atualizando = null;
  paginas.clear(); selos.clear();
  cacheImagens.forEach(p => p.then(u => URL.revokeObjectURL(u)).catch(() => {}));
  cacheImagens.clear();
  return limparMiniaturas();
}

const LIMITE_BAIXAR = 250 * 1024 * 1024; // acima disso o servidor corta no meio
const NO_DRIVE = 'Toque em "Abrir no Drive" e baixe por lá.';

async function buscarOriginal(arquivo, onProgresso) {
  const resposta = await fetch(`${FUNCAO}/original?id=${encodeURIComponent(arquivo.id)}`, { headers: await cabecalhos() });
  if (!resposta.ok) throw await erroDaResposta(resposta);
  const leitor = resposta.body.getReader();
  const partes = [];
  let recebido = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value);
    recebido += value.length;
    if (arquivo.tamanho) onProgresso?.(Math.min(99, Math.floor((recebido / arquivo.tamanho) * 100)));
  }
  if (!recebido || (arquivo.tamanho && recebido < arquivo.tamanho)) throw new TypeError("incompleto"); // nunca entregar uma foto cortada
  return new Blob(partes, { type: arquivo.mime || "application/octet-stream" });
}

export async function baixarOriginal(arquivo, onProgresso) {
  let url;
  if (acervoDemo) {
    url = arquivo.demoUrl || demoUrlPorId.get(arquivo.id);
  } else {
    if (arquivo.tamanho > LIMITE_BAIXAR) throw new Error(`Este arquivo é grande demais para baixar pelo Hub. ${NO_DRIVE}`);
    let blob;
    for (let vez = 0; !blob; vez += 1) {
      try { blob = await buscarOriginal(arquivo, onProgresso); } catch (e) {
        if (e.status && e.status < 500) throw e; // apagado, sem permissão: tentar de novo não muda nada
        if (vez) throw e.status ? e : new Error(`O download parou no meio. Confira a internet e tente de novo. Se continuar: ${NO_DRIVE}`);
      }
    }
    url = URL.createObjectURL(blob);
  }
  const link = document.createElement("a");
  link.href = url;
  link.download = arquivo.nome || "foto";
  if (acervoDemo) { link.target = "_blank"; link.rel = "noopener"; }
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (!acervoDemo) setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

// O Google volta para o Hub com ?acervo=… depois do "Permitir". Lê uma vez e limpa o endereço.
export function retornoDoGoogle() {
  const params = new URLSearchParams(window.location.search);
  const resultado = params.get("acervo");
  if (!resultado) return null;
  params.delete("acervo");
  const resto = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${resto ? `?${resto}` : ""}${window.location.hash}`);
  return resultado;
}

export const MENSAGEM_RETORNO = {
  conectado: "Drive da AEF conectado. Agora escolha a pasta principal do acervo.",
  cancelado: "A conexão com o Drive foi cancelada.",
  expirado: "O pedido de conexão expirou. Tente conectar de novo.",
  "sem-drive": "O Drive não foi liberado. Na tela do Google, marque a permissão do Drive e tente de novo.",
  erro: "O Google não completou a conexão. Tente de novo.",
};
