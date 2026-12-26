import { supabase } from "@/lib/supabase";
import { restoreUserDirectory } from "@/lib/access";
import { enviarDocumento } from "@/data/juridico";
import { criarPdf } from "@/lib/pdf";
import { criarRelatorioPdf } from "@/lib/relatorioPdf";

// Plano de Ação (Regimento Interno, arts. 57 to 60) and Relatório Final:
// the organizer answers a few questions and the app writes the document, in the AEF letterhead,
// into Documentos (category "Planos & Relatórios de ação").

// ─── Questions ───────────────────────────────────────────────────────────────
// tipo: texto (short), longo (paragraph), numero, dinheiro, varias (checkboxes)
export const PERGUNTAS_PLANO = [
  { id: "objetivo", texto: "Qual o objetivo da ação?", tipo: "longo", obrigatoria: true },
  { id: "publico", texto: "Quem será atendido?", tipo: "texto", obrigatoria: true, dica: "Ex.: pessoas em situação de rua do centro de Belém" },
  { id: "beneficiarios", texto: "Quantas pessoas, mais ou menos?", tipo: "numero", obrigatoria: true },
  { id: "equipe", texto: "Equipe prevista e a função de cada um (opcional)", tipo: "longo", obrigatoria: false, dica: "Uma pessoa por linha. Ex.: Ana: cozinha · Bruno: transporte" },
  { id: "logistica", texto: "Logística e materiais necessários", tipo: "longo", obrigatoria: true, dica: "Transporte, estrutura, alimentos, kits…" },
  { id: "orcamento", texto: "Orçamento estimado (R$)", tipo: "dinheiro", obrigatoria: true },
  { id: "fontes", texto: "De onde vem o recurso?", tipo: "varias", opcoes: ["Caixa da AEF", "Doações", "Patrocínio", "Parceiro"], obrigatoria: true },
  { id: "parcerias", texto: "Parcerias envolvidas", tipo: "texto", dica: "Deixe em branco se não houver" },
  { id: "campanha", texto: "Campanha de divulgação ou arrecadação", tipo: "texto", dica: "Deixe em branco se não houver" },
];

export const PERGUNTAS_RELATORIO = [
  { id: "receitas", texto: "Quanto entrou para a ação (R$)?", tipo: "dinheiro", obrigatoria: true },
  { id: "gastos", texto: "Gastos e comprovantes", tipo: "gastos" },
  { id: "despesas", texto: "Quanto foi gasto (R$)?", tipo: "dinheiro", obrigatoria: true, dica: "Soma sozinho com os gastos acima" },
  { id: "materiais", texto: "Materiais usados e sobras devolvidas ao estoque", tipo: "longo", obrigatoria: true },
  { id: "fotos", texto: "Link das fotos e registros", tipo: "texto", dica: "Álbum do Drive ou do Marketing" },
  { id: "licoes", texto: "Lições aprendidas e sugestões para a próxima", tipo: "longo", obrigatoria: true },
];

export const PLANO_STATUS = {
  rascunho: { label: "Rascunho", tone: "neutral" },
  enviado: { label: "Aguardando parecer", tone: "amber" },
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

// Financeiro, Super Admin and anyone RH marked as "aprova o orçamento" (e.g. the treasurer)
export const podeAvaliarPlano = user => ["super_admin", "financeiro"].includes(user?.profileId) || !!user?.aprovaOrcamento;
// President and vice, by the position RH writes in Acessos (same rule as eh_presidencia, SQL 043)
export const ehPresidencia = user => /(^|[^\p{L}])president[ea](?!\p{L})/iu.test(user?.position || "") && !/(^|[^\p{L}])ex(?!\p{L})/iu.test(user?.position || "");

// Nobody reviews the plan of an action they lead, and when someone from Financeiro leads it
// the review goes to the president or the vice. The database decides (SQL 043); demo repeats the rule.
// Returns { [acaoId]: { daPresidencia, posso } } for the open actions.
export async function listPareceres(acoes, user) {
  if (supabase) {
    const { data, error } = await supabase.rpc("pareceres_dos_planos");
    if (error) throw error;
    return Object.fromEntries(data.map(r => [r.acao_id, { daPresidencia: r.da_presidencia, posso: r.posso }]));
  }
  const membros = restoreUserDirectory();
  return Object.fromEntries(acoes.map(a => {
    const ids = a.coordenacao.length ? a.coordenacao : [a.responsavelId].filter(Boolean);
    const daPresidencia = membros.some(m => ids.includes(m.id) && (m.profileId === "financeiro" || m.aprovaOrcamento) && !ehPresidencia(m));
    return [a.id, { daPresidencia, posso: !ids.includes(user?.id) && (daPresidencia ? ehPresidencia(user) : podeAvaliarPlano(user)) }];
  }));
}

const vazia = v => v == null || v === "" || (Array.isArray(v) && v.length === 0);
export const faltando = (perguntas, respostas) => perguntas.filter(q => q.obrigatoria && vazia(respostas?.[q.id]));
// With the plan sent as a file, only the budget and where the money comes from stay required (the Financeiro needs them).
export const PLANO_COM_ARQUIVO = ["orcamento", "fontes"];
export const faltandoNoPlano = respostas => faltando(
  respostas?.arquivo ? PERGUNTAS_PLANO.filter(q => PLANO_COM_ARQUIVO.includes(q.id)) : PERGUNTAS_PLANO, respostas);

// The plan as a ready file (Word, PDF, photo): it goes to Documentos > Ações, tied to the action,
// and the plan keeps a small reference { id, nome, path, conteudo (demo only) }.
export async function enviarArquivoPlano(acao, file, user) {
  const ext = (file.name.match(/\.[a-z0-9]{1,5}$/i) || [""])[0].toLowerCase();
  const doc = await enviarDocumento(file, {
    nome: `Plano de Ação (arquivo) — ${acao.nome} (${acao.data})${ext}`,
    categoria: "acoes", origem: "plano_arquivo", acaoId: acao.id, responsavel: user?.name || acao.responsavel || "",
  });
  return { id: doc.id, nome: doc.nome, path: doc.path || "", ...(doc.conteudo ? { conteudo: doc.conteudo } : {}) };
}

const brl = v => (vazia(v) ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
export const respostaTexto = (q, v) => {
  if (vazia(v)) return "—";
  if (q.tipo === "dinheiro") return brl(v);
  if (q.tipo === "gastos") return v.map(g => [g.data ? g.data.split("-").reverse().join("/") : "", g.descricao, g.loja, brl(g.valor), g.arquivoNome ? "comprovante anexo" : "sem comprovante"].filter(Boolean).join(" · ")).join(String.fromCharCode(10));
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
};

// ─── Plan workflow ───────────────────────────────────────────────────────────
// updateAcao comes from data/acoes (it already handles demo mode).
export const salvarPlano = (acao, respostas, updateAcao) => updateAcao(acao.id, { plano: respostas, plano_status: "rascunho" });

export async function enviarPlano(acao, respostas, updateAcao) {
  const falta = faltandoNoPlano(respostas);
  if (falta.length) throw Object.assign(new Error(`Responda: ${falta[0].texto}`), { code: "P0001" });
  return updateAcao(acao.id, { plano: respostas, plano_status: "enviado", plano_enviado_em: new Date().toISOString() });
}

// The review (Financeiro or Presidência). Online through the database function, so nobody else can approve.
export async function avaliarPlano(acao, status, parecer, user, updateAcao, getAcao) {
  if (!supabase) {
    if (!(await listPareceres([await getAcao(acao.id)], user))[acao.id].posso) throw Object.assign(new Error("Outra pessoa dá o parecer deste plano."), { code: "P0001" });
    if (status !== "aprovado" && (parecer || "").trim().length < 5) throw Object.assign(new Error("Escreva os ajustes ou o motivo."), { code: "P0001" });
    return updateAcao(acao.id, { plano_status: status, plano_parecer: parecer?.trim() || null, plano_avaliado_por: user?.id ?? null, plano_avaliado_em: new Date().toISOString() });
  }
  const { error } = await supabase.rpc("avaliar_plano", { p_acao: acao.id, p_status: status, p_parecer: parecer || "" });
  if (error) throw error;
  return getAcao(acao.id);
}

// ─── The document (AEF letterhead, like the Regimento) ───────────────────────
// The logo goes inside the PDF, so the document shows it when downloaded or opened in the private viewer.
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
    return { dataUrl: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
  };
  try {
    // never hold the document back for the logo: a text header is fine after 4 seconds
    logoCache = await Promise.race([carregar(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))]);
  } catch {
    return null;
  }
  return logoCache;
}

export async function gerarDocumentoPdf({ titulo, subtitulo, secoes, rodape, anexos }) {
  return criarPdf({ titulo, subtitulo, secoes, rodape, anexos, logo: await logoEmbutida() });
}

const arquivo = (pdf, nome) => new File([pdf], nome, { type: "application/pdf" });
const hoje = () => new Date().toLocaleDateString("pt-BR");

// Archived when the review is given, so the plan and the review stay together.
export async function arquivarPlano(acao, user, daPresidencia = false) {
  const respostas = acao.plano || {};
  const status = PLANO_STATUS[acao.planoStatus]?.label || acao.planoStatus;
  const pdf = await gerarDocumentoPdf({
    titulo: "Plano de Ação",
    subtitulo: `${acao.nome} · ${acao.data}${acao.local ? ` · ${acao.local}` : ""}`,
    secoes: [
      { titulo: "Identificação", linhas: [["Ação", acao.nome], ["Data", acao.data], ["Local", acao.local || "—"], ["Responsável", acao.responsavel || "—"]] },
      { titulo: "Plano", linhas: [
        ...(respostas.arquivo ? [["Plano em arquivo", `${respostas.arquivo.nome} (no Hub, abra este documento e toque em "Plano enviado")`]] : []),
        ...PERGUNTAS_PLANO.filter(q => !respostas.arquivo || !vazia(respostas[q.id])).map(q => [q.texto, respostaTexto(q, respostas[q.id])]),
      ] },
      {
        titulo: daPresidencia ? "Parecer da Presidência" : "Parecer do Setor Financeiro",
        linhas: [["Parecer", status], ...(acao.planoParecer ? [["Ajustes / motivo", acao.planoParecer]] : []), ["Por", user?.name || acao.planoAvaliadoPor || "—"], ["Em", hoje()]],
      },
    ],
    rodape: `Gerado pelo AEF Hub em ${hoje()}`,
  });
  return enviarDocumento(arquivo(pdf, `Plano de Ação — ${acao.nome} (${acao.data}).pdf`), {
    categoria: "acoes", origem: "plano_acao", acaoId: acao.id, responsavel: acao.responsavel || "", dados: { plano: respostas, status: acao.planoStatus },
  });
}

// Final report: what the app already knows (team, attendance, people served, notes) + the answers.
export async function gerarRelatorioFinal(acao, { presentes, ausentes, respostas: comArquivos, user }) {
  const rel = acao.relatorio || {};
  // receipts: photos become pages at the end of the PDF; PDF receipts go to Documentos next to it
  const gastos = comArquivos.gastos || [];
  const { imagemParaPdf } = await import("@/lib/lerComprovante");
  const anexos = [];
  for (const [i, g] of gastos.entries()) {
    if (!g.arquivo?.type?.startsWith("image/")) continue;
    anexos.push({ titulo: `Comprovante ${i + 1}: ${[g.descricao, g.loja, brl(g.valor)].filter(Boolean).join(" · ")}`, ...(await imagemParaPdf(g.arquivo)) });
  }
  const respostas = { ...comArquivos, gastos: gastos.map(({ arquivo, ...g }) => g) };
  const orcado = acao.plano?.orcamento;
  const rodape = `Entregue por ${user?.name || "—"} em ${hoje()} · AEF Hub`;
  const atendidas = vazia(rel.publico) || !Number.isFinite(Number(rel.publico)) ? null : Number(rel.publico);
  const pdfNovo = () => criarRelatorioPdf({
    nome: acao.nome,
    linhaDeApoio: [acao.data, acao.local, acao.responsavel && `Responsável: ${acao.responsavel}`].filter(Boolean).join("  ·  "),
    numeros: [
      ...(atendidas === null ? [] : [[atendidas, atendidas === 1 ? "pessoa atendida" : "pessoas atendidas"]]),
      ...(presentes.length ? [[presentes.length, presentes.length === 1 ? "pessoa na equipe" : "pessoas na equipe"]] : []),
    ],
    secoes: [
      ...(atendidas === null ? [{ titulo: "Pessoas atendidas", texto: "Não informado" }] : []),
      ...(rel.resumo ? [{ titulo: "Como foi", texto: rel.resumo }] : []),
      ...((rel.servido || []).length ? [{ titulo: "O que foi servido ou entregue", itens: rel.servido.map(s => [s.item, s.qtd]) }] : []),
      { titulo: "Equipe presente", texto: presentes.join(", ") || "—" },
      ...(ausentes.length ? [{ titulo: "Não foram", texto: ausentes.join(", ") }] : []),
      { titulo: "Prestação de contas", barras: [
        ...(orcado ? [["Orçamento previsto no plano", orcado, "claro"]] : []),
        ...(vazia(respostas.receitas) ? [] : [["Quanto entrou", respostas.receitas]]),
        ...(vazia(respostas.despesas) ? [] : [["Quanto foi gasto", respostas.despesas, "vermelho"]]),
      ] },
      ...(respostas.gastos.length ? [{ titulo: "Gastos e comprovantes", itens: respostas.gastos.map(g => [
        g.descricao || g.loja || "Gasto", brl(g.valor),
        [g.data ? g.data.split("-").reverse().join("/") : "", g.descricao ? g.loja : "", g.arquivoNome ? "comprovante anexo" : "sem comprovante"].filter(Boolean).join(" · "),
      ]) }] : []),
      ...PERGUNTAS_RELATORIO.filter(q => ["materiais", "licoes", "fotos"].includes(q.id) && (q.obrigatoria || !vazia(respostas[q.id]))).map(q => ({
        titulo: { materiais: "Materiais e sobras", licoes: "Lições para a próxima", fotos: "Fotos e registros" }[q.id], texto: respostaTexto(q, respostas[q.id]),
      })),
      // the report goes to Documentos, which every member reads: occurrences stay in RH's confidential panel
      { titulo: "Ocorrências", texto: "Registradas no painel de Ocorrências do RH (confidencial)." },
    ],
    rodape,
    anexos,
  });
  // the plain version: only if the new look fails to load, so finishing the action never stops
  const pdfSimples = () => gerarDocumentoPdf({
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
        ...PERGUNTAS_RELATORIO.filter(q => ["receitas", "gastos", "despesas", "materiais"].includes(q.id)).map(q => [q.texto, respostaTexto(q, respostas[q.id])]),
          ...(anexos.length ? [["Comprovantes", `${anexos.length} ${anexos.length === 1 ? "foto anexada" : "fotos anexadas"} no fim deste relatório`]] : []),
      ] },
      { titulo: "Ocorrências, registros e lições", linhas: [
        // the report goes to Documentos, which every member reads: occurrences stay in RH's confidential panel
        ["Ocorrências", "Registradas no painel de Ocorrências do RH (confidencial)."],
        ...PERGUNTAS_RELATORIO.filter(q => ["fotos", "licoes"].includes(q.id)).map(q => [q.texto, respostaTexto(q, respostas[q.id])]),
      ] },
    ],
    rodape,
    anexos,
  });
  const pdf = await pdfNovo().catch(e => { console.warn("Relatório Final no modelo simples:", e); return pdfSimples(); });
  const doc = await enviarDocumento(arquivo(pdf, `Relatório Final — ${acao.nome} (${acao.data}).pdf`), {
    categoria: "acoes", origem: "relatorio_final", acaoId: acao.id, responsavel: user?.name || "", dados: { relatorio: respostas },
  });
  for (const [i, g] of gastos.entries()) {
    if (!g.arquivo || g.arquivo.type?.startsWith("image/")) continue;
    await enviarDocumento(g.arquivo, {
      nome: `Comprovante ${i + 1} — ${acao.nome} (${acao.data})${g.loja ? ` — ${g.loja}` : ""}.pdf`,
      categoria: "acoes", origem: "comprovante", acaoId: acao.id, responsavel: user?.name || "",
    });
  }
  return doc;
}

// An action that did not happen: a cancellation record goes to Documentos (Ações), like the final report.
export async function gerarTermoCancelamento(acao, { motivo, gastos, equipe, user }) {
  const plano = PLANO_STATUS[acao.planoStatus] || PLANO_STATUS.rascunho;
  const orcado = acao.plano?.orcamento;
  const pdf = await gerarDocumentoPdf({
    titulo: "Ação cancelada",
    subtitulo: `${acao.nome} · prevista para ${acao.data}${acao.local ? ` · ${acao.local}` : ""}`,
    secoes: [
      { titulo: "A ação", linhas: [
        ["Tipo", acao.tipo || "—"], ["Data prevista", acao.data], ["Local", acao.local || "—"], ["Responsável", acao.responsavel || "—"],
        ["Equipe escalada", equipe.join(", ") || "Ninguém escalado"],
      ] },
      { titulo: "Plano de Ação", linhas: [
        ["Situação do plano", plano.label],
        ...(orcado ? [["Orçamento previsto", brl(orcado)]] : []),
        ...(acao.planoParecer ? [["Parecer do plano", acao.planoParecer]] : []),
      ] },
      { titulo: "O que houve", linhas: [
        ["Motivo", motivo.trim()],
        ["Gastos ou compromissos já feitos", (gastos || "").trim() || "Nenhum informado"],
      ] },
    ],
    rodape: `Encerrada por ${user?.name || "—"} em ${hoje()} · AEF Hub`,
  });
  return enviarDocumento(arquivo(pdf, `Ação cancelada — ${acao.nome} (${acao.data}).pdf`), {
    categoria: "acoes", origem: "cancelamento", acaoId: acao.id, responsavel: user?.name || "", dados: { motivo: motivo.trim(), gastos: (gastos || "").trim() },
  });
}
