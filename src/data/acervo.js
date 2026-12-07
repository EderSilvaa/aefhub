import { supabase } from "@/lib/supabase";
import { ACERVO_MOCK } from "@/data/marketing";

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
// Imita um Drive com pastas dentro de pastas: alguns álbuns soltos, uma pasta "Arquivo 2025"
// com álbuns dentro e uma pasta só com documentos.
const DEMO_PASTAS = (() => {
  const grupos = new Map();
  ACERVO_MOCK.forEach(item => {
    const nome = item.acao && item.acao !== "—" ? item.acao : "Identidade visual";
    if (!grupos.has(nome)) grupos.set(nome, []);
    grupos.get(nome).push(item);
  });
  const lista = [...grupos.entries()];
  const pastas = [];
  const guardadas = lista.length >= 3 ? 2 : 0;
  lista.forEach(([nome, itens], index) => {
    pastas.push({ id: `demo-${index}`, nome, criadoEm: new Date(2026, 10, 30 - index).toISOString(), paiId: index >= lista.length - guardadas ? "demo-arquivo" : "demo-raiz", itens, documentos: [] });
  });
  pastas.push({ id: "demo-arquivo", nome: "Arquivo 2025", criadoEm: new Date(2025, 11, 20).toISOString(), paiId: "demo-raiz", itens: [], documentos: [] });
  pastas.push({
    id: "demo-docs", nome: "Formulários e cronogramas", criadoEm: new Date(2025, 11, 11).toISOString(), paiId: "demo-raiz", itens: [],
    documentos: [
      { id: "demo-doc-1", nome: "Cronograma de ações 2026", mime: "application/vnd.google-apps.spreadsheet", tipo: "planilha", tamanho: null, modificadoEm: new Date(2026, 10, 2).toISOString(), link: null, baixavel: true },
      { id: "demo-doc-2", nome: "Ficha de inscrição de voluntários", mime: "application/vnd.google-apps.form", tipo: "formulario", tamanho: null, modificadoEm: new Date(2026, 8, 14).toISOString(), link: null, baixavel: false },
      { id: "demo-doc-3", nome: "Relatório de patrocínio.pdf", mime: "application/pdf", tipo: "pdf", tamanho: 482000, modificadoEm: new Date(2026, 3, 25).toISOString(), link: null, baixavel: true },
    ],
  });
  return pastas;
})();

const demoFilhas = id => DEMO_PASTAS.filter(p => p.paiId === id);
const demoDescendentes = id => [id, ...demoFilhas(id).flatMap(p => demoDescendentes(p.id))];
function demoResumo(pasta) {
  const todas = demoDescendentes(pasta.id).map(id => DEMO_PASTAS.find(p => p.id === id)).filter(Boolean);
  const foto = todas.find(p => p.itens.length)?.itens[0];
  const temDocs = todas.some(p => p.documentos.length);
  return {
    id: pasta.id, nome: pasta.nome, criadoEm: pasta.criadoEm,
    capaId: foto ? `demo-foto-${foto.id}` : null,
    conteudo: foto ? "fotos" : temDocs ? "documentos" : "vazia",
    subpastas: demoFilhas(pasta.id).length,
  };
}
function demoCaminho(id) {
  const trilha = [];
  let atual = DEMO_PASTAS.find(p => p.id === id);
  while (atual) { trilha.unshift({ id: atual.id, nome: atual.nome }); atual = DEMO_PASTAS.find(p => p.id === atual.paiId); }
  return trilha;
}

const demoArquivo = item => ({
  id: `demo-foto-${item.id}`,
  nome: item.nome,
  tipo: "foto",
  mime: "image/jpeg",
  tamanho: null,
  criadoEm: null,
  link: null,
  temMiniatura: true,
  demoUrl: item.url,
});

const demoUrlPorId = new Map(ACERVO_MOCK.map(item => [`demo-foto-${item.id}`, item.url]));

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

export async function listarAlbuns() {
  if (acervoDemo) return demoFilhas("demo-raiz").map(demoResumo);
  const { albuns } = await chamar("albuns");
  return albuns;
}

export async function listarArquivos(albumId, proxima) {
  if (acervoDemo) {
    const pasta = DEMO_PASTAS.find(item => item.id === albumId);
    return {
      arquivos: (pasta?.itens || []).map(demoArquivo),
      proxima: null,
      subpastas: demoFilhas(albumId).map(demoResumo),
      documentos: pasta?.documentos || [],
      caminho: demoCaminho(albumId),
    };
  }
  return chamar("arquivos", { albumId, proxima });
}

export async function buscarNoAcervo(termo) {
  if (acervoDemo) {
    const texto = termo.trim().toLowerCase();
    const arquivos = DEMO_PASTAS.flatMap(album => album.itens
      .filter(item => item.nome.toLowerCase().includes(texto))
      .map(item => ({ ...demoArquivo(item), album: album.nome, albumId: album.id })));
    return { arquivos };
  }
  return chamar("buscar", { termo });
}

export async function importarPasta({ link, nomeAlbum, albumId }) {
  if (acervoDemo) throw new Error("Na demonstração a importação não copia nada. Use o Hub de verdade.");
  return chamar("importar", { link, nomeAlbum, albumId });
}

export async function salvarProtegidaNoDrive({ albumId, nome, imagem }) {
  if (acervoDemo) throw new Error("Na demonstração a foto protegida não vai para o Drive.");
  return chamar("salvar_protegida", { albumId, nome, imagem });
}

// Imagens: buscadas com o login do membro e guardadas em memória enquanto o Hub está aberto.
const cacheImagens = new Map();
const fila = [];
let ativos = 0;
const LIMITE = 6;

function proximoDaFila() {
  if (ativos >= LIMITE || !fila.length) return;
  const tarefa = fila.shift();
  ativos += 1;
  tarefa().finally(() => { ativos -= 1; proximoDaFila(); });
}

export function urlDaImagem(id, tamanho = 480) {
  if (acervoDemo) return Promise.resolve(demoUrlPorId.get(id) || "");
  const chave = `${id}@${tamanho}`;
  if (!cacheImagens.has(chave)) {
    const promessa = new Promise((resolve, reject) => {
      fila.push(async () => {
        try {
          const resposta = await fetch(`${FUNCAO}/imagem?id=${encodeURIComponent(id)}&s=${tamanho}`, { headers: await cabecalhos() });
          if (!resposta.ok) throw await erroDaResposta(resposta);
          resolve(URL.createObjectURL(await resposta.blob()));
        } catch (erro) {
          cacheImagens.delete(chave);
          reject(erro);
        }
      });
      proximoDaFila();
    });
    cacheImagens.set(chave, promessa);
  }
  return cacheImagens.get(chave);
}

export async function baixarOriginal(arquivo) {
  let url;
  if (acervoDemo) {
    url = arquivo.demoUrl || demoUrlPorId.get(arquivo.id);
    if (!url) throw new Error("Na demonstração os documentos não baixam. Use o Hub de verdade.");
  } else {
    const resposta = await fetch(`${FUNCAO}/original?id=${encodeURIComponent(arquivo.id)}`, { headers: await cabecalhos() });
    if (!resposta.ok) throw await erroDaResposta(resposta);
    url = URL.createObjectURL(await resposta.blob());
  }
  const link = document.createElement("a");
  link.href = url;
  link.download = arquivo.nome || "foto";
  link.target = "_blank";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (!acervoDemo) setTimeout(() => URL.revokeObjectURL(url), 30_000);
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
