import { supabase } from "@/lib/supabase";
import { enviarDocumento } from "@/data/juridico";

// Plano de Ação (Regimento Interno, arts. 57 to 60) and Relatório Final:
// the organizer answers a few questions and the app writes the document, in the AEF letterhead,
// into Documentos (category "Planos & Relatórios de ação").

// ─── Questions ───────────────────────────────────────────────────────────────
// tipo: texto (short), longo (paragraph), numero, dinheiro, varias (checkboxes)
export const PERGUNTAS_PLANO = [
  { id: "objetivo", texto: "Qual o objetivo da ação?", tipo: "longo", obrigatoria: true },
  { id: "publico", texto: "Quem será atendido?", tipo: "texto", obrigatoria: true, dica: "Ex.: pessoas em situação de rua do centro de Belém" },
  { id: "beneficiarios", texto: "Quantas pessoas, mais ou menos?", tipo: "numero", obrigatoria: true },
  { id: "equipe", texto: "Equipe prevista e a função de cada um", tipo: "longo", obrigatoria: true, dica: "Uma pessoa por linha. Ex.: Ana: cozinha · Bruno: transporte" },
  { id: "logistica", texto: "Logística e materiais necessários", tipo: "longo", obrigatoria: true, dica: "Transporte, estrutura, alimentos, kits…" },
  { id: "orcamento", texto: "Orçamento estimado (R$)", tipo: "dinheiro", obrigatoria: true },
  { id: "fontes", texto: "De onde vem o recurso?", tipo: "varias", opcoes: ["Caixa da AEF", "Doações", "Patrocínio", "Parceiro"], obrigatoria: true },
  { id: "parcerias", texto: "Parcerias envolvidas", tipo: "texto", dica: "Deixe em branco se não houver" },
  { id: "campanha", texto: "Campanha de divulgação ou arrecadação", tipo: "texto", dica: "Deixe em branco se não houver" },
];

export const PERGUNTAS_RELATORIO = [
  { id: "receitas", texto: "Quanto entrou para a ação (R$)?", tipo: "dinheiro", obrigatoria: true },
  { id: "despesas", texto: "Quanto foi gasto (R$)?", tipo: "dinheiro", obrigatoria: true },
  { id: "despesas_detalhe", texto: "Principais gastos e onde estão os comprovantes", tipo: "longo", obrigatoria: true, dica: "Ex.: pães R$ 180 (nota no grupo do Financeiro)" },
  { id: "materiais", texto: "Materiais usados e sobras devolvidas ao estoque", tipo: "longo", obrigatoria: true },
  { id: "fotos", texto: "Link das fotos e registros", tipo: "texto", dica: "Álbum do Drive ou do Marketing" },
  { id: "licoes", texto: "Lições aprendidas e sugestões para a próxima", tipo: "longo", obrigatoria: true },
];

export const PLANO_STATUS = {
  rascunho: { label: "Rascunho", tone: "neutral" },
  enviado: { label: "Aguardando o Financeiro", tone: "amber" },
  aprovado: { label: "Aprovado", tone: "green" },
  aprovado_ajustes: { label: "Aprovado com ajustes", tone: "green" },
  nao_recomendado: { label: "Não recomendado", tone: "red" },
};

export const PARECERES = [
  ["aprovado", "Aprovar"],
  ["aprovado_ajustes", "Aprovar com ajustes"],
  ["nao_recomendado", "Recomendar que não seja realizada"],
];

// The final report document started on this day; actions finished before it are not "pending".
export const RELATORIO_FINAL_DESDE = "2026-11-28";

export const podeAvaliarPlano = user => ["super_admin", "financeiro"].includes(user?.profileId);

const vazia = v => v == null || v === "" || (Array.isArray(v) && v.length === 0);
export const faltando = (perguntas, respostas) => perguntas.filter(q => q.obrigatoria && vazia(respostas?.[q.id]));

const brl = v => (vazia(v) ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
export const respostaTexto = (q, v) => {
  if (vazia(v)) return "—";
  if (q.tipo === "dinheiro") return brl(v);
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
};

// ─── Plan workflow ───────────────────────────────────────────────────────────
// updateAcao comes from data/acoes (it already handles demo mode).
export const salvarPlano = (acao, respostas, updateAcao) => updateAcao(acao.id, { plano: respostas, plano_status: "rascunho" });

export async function enviarPlano(acao, respostas, updateAcao) {
  const falta = faltando(PERGUNTAS_PLANO, respostas);
  if (falta.length) throw Object.assign(new Error(`Responda: ${falta[0].texto}`), { code: "P0001" });
  return updateAcao(acao.id, { plano: respostas, plano_status: "enviado", plano_enviado_em: new Date().toISOString() });
}

// Financeiro's review. Online through the database function, so nobody else can approve.
export async function avaliarPlano(acao, status, parecer, user, updateAcao, getAcao) {
  if (!supabase) {
    if (status !== "aprovado" && (parecer || "").trim().length < 5) throw Object.assign(new Error("Escreva os ajustes ou o motivo."), { code: "P0001" });
    return updateAcao(acao.id, { plano_status: status, plano_parecer: parecer?.trim() || null, plano_avaliado_por: user?.id ?? null, plano_avaliado_em: new Date().toISOString() });
  }
  const { error } = await supabase.rpc("avaliar_plano", { p_acao: acao.id, p_status: status, p_parecer: parecer || "" });
  if (error) throw error;
  return getAcao(acao.id);
}

// ─── The document (AEF letterhead, like the Regimento) ───────────────────────
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const para = s => esc(s).replace(/\n/g, "<br>");

// The logo goes inside the file (small PNG), so the document shows it when downloaded or
// opened in the private viewer, where links to the app's own files do not load.
let logoCache = null;
async function logoEmbutida() {
  if (logoCache) return logoCache;
  const carregar = async () => {
    const blob = await (await fetch("/logo-vermelha.png")).blob();
    const img = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = Math.round((img.height / img.width) * 320);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  };
  try {
    // never hold the document back for the logo: a text header is fine after 4 seconds
    logoCache = await Promise.race([carregar(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))]);
  } catch {
    return "";
  }
  return logoCache;
}

export async function gerarHtml({ titulo, subtitulo, secoes, rodape }) {
  const logo = await logoEmbutida();
  const blocos = secoes.map(sec => `
    <h2>${esc(sec.titulo)}</h2>
    <table>${sec.linhas.map(([rotulo, valor]) => `<tr><th>${esc(rotulo)}</th><td>${para(valor)}</td></tr>`).join("")}</table>`).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #222; max-width: 760px; margin: 24px auto; padding: 0 20px; line-height: 1.5; }
  header { text-align: center; border-bottom: 3px solid #b5121b; padding-bottom: 12px; margin-bottom: 20px; }
  header img { height: 64px; }
  h1 { color: #8a1c1c; font-size: 20px; text-align: center; margin: 18px 0 2px; }
  .sub { text-align: center; color: #555; margin: 0 0 18px; }
  h2 { color: #8a1c1c; font-size: 15px; margin: 22px 0 8px; border-bottom: 1px solid #eee; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { text-align: left; vertical-align: top; width: 34%; padding: 6px 10px 6px 0; color: #444; font-weight: 600; }
  td { padding: 6px 0; }
  tr + tr th, tr + tr td { border-top: 1px solid #f1f1f1; }
  footer { margin-top: 32px; padding-top: 10px; border-top: 3px solid #b5121b; font-size: 12px; color: #666; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
</style></head><body>
<header>${logo ? `<img src="${logo}" alt="Amor em Foco">` : "<strong>AMOR EM FOCO</strong>"}</header>
<h1>${esc(titulo)}</h1>
<p class="sub">${esc(subtitulo)}</p>
${blocos}
<footer><span><b>ASSOCIAÇÃO AMOR EM FOCO</b> · CNPJ 53.757.788/0001-41</span><span>${esc(rodape)}</span></footer>
</body></html>`;
}

const arquivo = (html, nome) => new File([html], nome, { type: "text/html" });
const hoje = () => new Date().toLocaleDateString("pt-BR");

// Archived when the Financeiro gives the review, so the plan and the review stay together.
export async function arquivarPlano(acao, user) {
  const respostas = acao.plano || {};
  const status = PLANO_STATUS[acao.planoStatus]?.label || acao.planoStatus;
  const html = await gerarHtml({
    titulo: "Plano de Ação",
    subtitulo: `${acao.nome} · ${acao.data}${acao.local ? ` · ${acao.local}` : ""}`,
    secoes: [
      { titulo: "Identificação", linhas: [["Ação", acao.nome], ["Data", acao.data], ["Local", acao.local || "—"], ["Responsável", acao.responsavel || "—"]] },
      { titulo: "Plano", linhas: PERGUNTAS_PLANO.map(q => [q.texto, respostaTexto(q, respostas[q.id])]) },
      {
        titulo: "Parecer do Setor Financeiro",
        linhas: [["Parecer", status], ...(acao.planoParecer ? [["Ajustes / motivo", acao.planoParecer]] : []), ["Por", user?.name || acao.planoAvaliadoPor || "—"], ["Em", hoje()]],
      },
    ],
    rodape: `Gerado pelo AEF Hub em ${hoje()}`,
  });
  return enviarDocumento(arquivo(html, `Plano de Ação — ${acao.nome} (${acao.data}).html`), {
    categoria: "acoes", origem: "plano_acao", acaoId: acao.id, responsavel: acao.responsavel || "", dados: { plano: respostas, status: acao.planoStatus },
  });
}

// Final report: what the app already knows (team, attendance, people served, notes) + the answers.
export async function gerarRelatorioFinal(acao, { presentes, ausentes, respostas, user }) {
  const rel = acao.relatorio || {};
  const orcado = acao.plano?.orcamento;
  const html = await gerarHtml({
    titulo: "Relatório Final",
    subtitulo: `${acao.nome} · ${acao.data}${acao.local ? ` · ${acao.local}` : ""}`,
    secoes: [
      { titulo: "A ação", linhas: [
        ["Data", acao.data], ["Local", acao.local || "—"], ["Responsável", acao.responsavel || "—"],
        ["Pessoas atendidas", rel.publico ?? "Não informado"],
        ["Equipe presente", presentes.join(", ") || "—"],
        ...(ausentes.length ? [["Não foram", ausentes.join(", ")]] : []),
        ...(rel.resumo ? [["Como foi", rel.resumo]] : []),
        ...((rel.servido || []).length ? [["Servido ou entregue", rel.servido.map(s => `${s.item}: ${s.qtd}`).join("\n")]] : []),
      ] },
      { titulo: "Prestação de contas", linhas: [
        ...(orcado ? [["Orçamento previsto no plano", brl(orcado)]] : []),
        ...PERGUNTAS_RELATORIO.filter(q => ["receitas", "despesas", "despesas_detalhe", "materiais"].includes(q.id)).map(q => [q.texto, respostaTexto(q, respostas[q.id])]),
      ] },
      { titulo: "Ocorrências, registros e lições", linhas: [
        ["Ocorrências relevantes", rel.ocorrencias || "Nenhuma registrada"],
        ...PERGUNTAS_RELATORIO.filter(q => ["fotos", "licoes"].includes(q.id)).map(q => [q.texto, respostaTexto(q, respostas[q.id])]),
      ] },
    ],
    rodape: `Entregue por ${user?.name || "—"} em ${hoje()} · AEF Hub`,
  });
  return enviarDocumento(arquivo(html, `Relatório Final — ${acao.nome} (${acao.data}).html`), {
    categoria: "acoes", origem: "relatorio_final", acaoId: acao.id, responsavel: user?.name || "", dados: { relatorio: respostas },
  });
}
