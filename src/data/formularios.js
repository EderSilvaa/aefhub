import { supabase } from "@/lib/supabase";
import { listAcoes, listEquipe, listFeedbacks } from "@/data/acoes";
import { ehEscrita, perguntasDe, TIPOS_PERGUNTA } from "@/data/inscricoes";

// Evaluation pages RH creates and sends by link (/avaliacao/<id>, no login): the volunteers'
// self-evaluation after an action, the periodic evaluation of a sector, or a blank one.
// Answers are kept for GUARDAR_MESES months and then deleted by the database (018_avaliacoes_internas.sql).
// In demo mode everything lives in this browser's localStorage, so the public page opened in
// another tab sees the same data.

const demo = !supabase;
const DEMO_FORMS = "aef_demo_avaliacoes_forms";
const DEMO_RESP = "aef_demo_avaliacoes_respostas";
const readLS = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } };
const writeLS = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full storage */ } };
const fail = (message, code = "P0001") => Object.assign(new Error(message), { code });

export const GUARDAR_MESES = 6;

export const TIPOS_FORMULARIO = [
  ["autoavaliacao", "Autoavaliação dos voluntários", "Depois de uma ação, cada voluntário conta como foi a experiência."],
  ["setor", "Avaliação de setor", "Avaliação mensal ou trimestral de um setor, com os critérios do RH."],
  ["livre", "Em branco", "Você escreve as perguntas do zero."],
];
export const tipoFormularioLabel = id => TIPOS_FORMULARIO.find(([key]) => key === id)?.[1] || "Avaliação";

const nota = (id, texto) => ({ id, texto, tipo: "nota", obrigatoria: true });
const aberta = (id, texto) => ({ id, texto, tipo: "texto", obrigatoria: false });

// Starting questions for each kind; RH can change them before sending.
export const MODELOS = {
  autoavaliacao: [
    nota("experiencia", "Como foi sua experiência nesta ação?"),
    nota("acolhimento", "Você se sentiu bem acolhido pela equipe?"),
    nota("orientacoes", "As orientações foram claras?"),
    nota("organizacao", "Como você avalia a organização da ação?"),
    nota("participacao", "Como você avalia a sua própria participação?"),
    { id: "voltaria", texto: "Você participaria de outra ação?", tipo: "simnao", obrigatoria: true },
    aberta("gostou", "O que você mais gostou?"),
    aberta("melhorar", "O que podemos melhorar?"),
  ],
  setor: [
    nota("comprometimento", "Comprometimento"),
    nota("prazos", "Cumprimento de prazos"),
    nota("comunicacao", "Comunicação com outros setores"),
    nota("reunioes", "Participação nas reuniões"),
    nota("organizacao", "Organização"),
    nota("entregas", "Entrega das demandas"),
    nota("proatividade", "Proatividade"),
    nota("pops", "Cumprimento dos POPs e normas"),
    aberta("comentarios", "Comentários e sugestões"),
  ],
  livre: [],
};

export const TIPOS_PERGUNTA_AVALIACAO = [["nota", "Nota de 1 a 5"], ...TIPOS_PERGUNTA];

export const NOTAS = [
  [1, "Muito ruim"], [2, "Ruim"], [3, "Regular"], [4, "Bom"], [5, "Ótimo"],
];

export const linkDaAvaliacao = id => `${window.location.origin}/avaliacao/${id}`;

const formFromRow = row => ({
  id: row.id,
  tipo: row.tipo,
  titulo: row.titulo,
  descricao: row.descricao || "",
  acaoId: row.acao_id || null,
  setor: row.setor || "",
  perguntas: perguntasDe({ perguntas: row.perguntas }),
  aberta: !!row.aberta,
  criadoEm: row.criado_em,
});

const respFromRow = row => ({ id: row.id, formId: row.form_id, nome: row.nome || "", respostas: row.respostas || {}, enviadoEm: row.enviado_em });

const dentroDoPrazo = iso => Date.now() - new Date(iso).getTime() < GUARDAR_MESES * 30.5 * 86400000;

// ─── Inside the Hub (RH) ─────────────────────────────────────────────────────
export async function listFormularios({ setor = null } = {}) {
  if (demo) {
    return readLS(DEMO_FORMS, []).filter(f => !setor || f.setor === setor).map(formFromRow)
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  }
  // also clears what is past the keeping time; harmless if it fails
  await supabase.rpc("limpar_avaliacoes_antigas").then(() => {}, () => {});
  let query = supabase.from("avaliacoes_form").select("*").order("criado_em", { ascending: false });
  if (setor) query = query.eq("setor", setor);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(formFromRow);
}

export async function listRespostas(formIds) {
  if (!formIds.length) return [];
  if (demo) {
    const todas = readLS(DEMO_RESP, []).filter(r => dentroDoPrazo(r.enviado_em));
    writeLS(DEMO_RESP, todas);
    return todas.filter(r => formIds.includes(r.form_id)).map(respFromRow);
  }
  const { data, error } = await supabase.from("avaliacoes_resposta").select("*").in("form_id", formIds).order("enviado_em", { ascending: false });
  if (error) throw error;
  return data.map(respFromRow);
}

// form: { tipo, titulo, descricao, acaoId, setor, perguntas }
export async function salvarFormulario(form, id = null) {
  const fields = {
    tipo: form.tipo,
    titulo: form.titulo.trim(),
    descricao: form.descricao?.trim() || null,
    acao_id: form.acaoId || null,
    setor: form.setor || null,
    perguntas: form.perguntas,
  };
  if (demo) {
    const lista = readLS(DEMO_FORMS, []);
    if (id) {
      const atual = lista.find(f => f.id === id);
      Object.assign(atual, fields);
      writeLS(DEMO_FORMS, lista);
      return formFromRow(atual);
    }
    const novo = { id: `demo-av-${Date.now().toString(36)}`, ...fields, aberta: true, criado_em: new Date().toISOString() };
    writeLS(DEMO_FORMS, [novo, ...lista]);
    return formFromRow(novo);
  }
  const query = id
    ? supabase.from("avaliacoes_form").update(fields).eq("id", id)
    : supabase.from("avaliacoes_form").insert(fields);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return formFromRow(data);
}

export async function abrirFecharFormulario(id, abertaAgora) {
  if (demo) {
    const lista = readLS(DEMO_FORMS, []);
    const atual = lista.find(f => f.id === id);
    atual.aberta = abertaAgora;
    writeLS(DEMO_FORMS, lista);
    return formFromRow(atual);
  }
  const { data, error } = await supabase.from("avaliacoes_form").update({ aberta: abertaAgora }).eq("id", id).select().single();
  if (error) throw error;
  return formFromRow(data);
}

export async function apagarFormulario(id) {
  if (demo) {
    writeLS(DEMO_FORMS, readLS(DEMO_FORMS, []).filter(f => f.id !== id));
    writeLS(DEMO_RESP, readLS(DEMO_RESP, []).filter(r => r.form_id !== id));
    return;
  }
  const { error } = await supabase.from("avaliacoes_form").delete().eq("id", id);
  if (error) throw error;
}

// ─── Public page (no login) ──────────────────────────────────────────────────
export async function getAvaliacaoPublica(id) {
  if (demo) {
    const f = readLS(DEMO_FORMS, []).find(x => x.id === id);
    if (!f) return null;
    const acao = f.acao_id ? (await listAcoes()).find(a => a.id === f.acao_id) : null;
    return { ...formFromRow(f), acaoNome: acao?.nome || "", acaoData: acao?.data || "" };
  }
  const { data, error } = await supabase.rpc("avaliacao_publica", { p_form: id });
  if (error) {
    if (error.code === "22P02") return null; // not a valid id
    throw error;
  }
  const row = data?.[0];
  if (!row) return null;
  return {
    id, tipo: row.tipo, titulo: row.titulo, descricao: row.descricao || "", setor: row.setor || "",
    perguntas: perguntasDe({ perguntas: row.perguntas }), aberta: !!row.aberta,
    acaoNome: row.acao_nome || "", acaoData: row.acao_data ? row.acao_data.split("-").reverse().join("/") : "",
  };
}

export async function responderAvaliacao(id, nome, respostas) {
  if (demo) {
    const f = readLS(DEMO_FORMS, []).find(x => x.id === id);
    if (!f?.aberta) throw fail("Esta avaliação não está recebendo respostas.");
    writeLS(DEMO_RESP, [...readLS(DEMO_RESP, []), { id: Date.now(), form_id: id, nome: nome.trim() || null, respostas, enviado_em: new Date().toISOString() }]);
    return;
  }
  const { error } = await supabase.rpc("responder_avaliacao", { p_form: id, p_nome: nome, p_respostas: respostas });
  if (error) throw error;
}

export function avaliacaoErrorMessage(error) {
  if (error?.code === "P0001") return error.message;
  if (["PGRST202", "42883"].includes(error?.code)) return "As avaliações ainda não estão disponíveis. Tente de novo mais tarde.";
  return "Não foi possível enviar. Confira sua internet e tente de novo.";
}

// ─── Results ─────────────────────────────────────────────────────────────────
// For each question: the average for scores, the counts for choices, the texts for written answers.
export function resumoDasRespostas(perguntas, respostas) {
  return perguntas.map(q => {
    const valores = respostas.map(r => r.respostas[q.id]).filter(v => v != null && v !== "" && !(Array.isArray(v) && !v.length));
    if (q.tipo === "nota") {
      const nums = valores.map(Number).filter(n => n >= 1 && n <= 5);
      return { ...q, total: nums.length, media: nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null };
    }
    if (ehEscrita(q.tipo)) return { ...q, total: valores.length, textos: valores };
    const contagem = {};
    valores.flat().forEach(v => { contagem[v] = (contagem[v] || 0) + 1; });
    const opcoes = q.tipo === "simnao" ? [["sim", "Sim"], ["nao", "Não"]] : (q.opcoes || []).map(o => [o, o]);
    return { ...q, total: valores.length, contagem: opcoes.map(([valor, texto]) => ({ texto, n: contagem[valor] || 0 })) };
  });
}

export const formatarMedia = m => (m == null ? "—" : m.toFixed(1).replace(".", ","));

// ─── Sector report ───────────────────────────────────────────────────────────
export const PERIODOS = [
  ["mes", "Este mês"],
  ["trimestre", "Últimos 3 meses"],
  ["ano", "Este ano"],
];

export function intervaloDe(periodo, hoje = new Date()) {
  const iso = d => d.toLocaleDateString("sv-SE");
  const ate = iso(hoje);
  if (periodo === "mes") return { de: `${ate.slice(0, 7)}-01`, ate };
  if (periodo === "ano") return { de: `${ate.slice(0, 4)}-01-01`, ate };
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1);
  return { de: iso(inicio), ate };
}

// Raw data: the sector's members, their places in actions in the period and their feedbacks.
// Online it comes from relatorio_setor(), which members of other sectors can't call for this one.
async function dadosDoSetor(area, de, ate) {
  if (!demo) {
    const { data, error } = await supabase.rpc("relatorio_setor", { p_area: area, p_de: de, p_ate: ate });
    if (error) throw error;
    return data;
  }
  const [equipe, acoes, feedbacks] = await Promise.all([listEquipe(), listAcoes(), listFeedbacks()]);
  const membros = equipe.filter(m => m.area === area).map(m => ({ id: m.id, nome: m.nome, cargo: m.cargo }));
  const ids = new Set(membros.map(m => m.id));
  const noPeriodo = acoes.filter(a => a.dataISO >= de && a.dataISO <= ate);
  const escalas = noPeriodo.flatMap(a => (a.presencaOrganizadores || []).filter(p => ids.has(p.membroId)).map(p => ({
    membro_id: p.membroId, acao_id: a.id, acao_nome: a.nome, data: a.dataISO, concluida: a.status === "concluída", presenca: p.presenca,
  })));
  const fbs = feedbacks.filter(f => ids.has(f.membroId) && noPeriodo.some(a => a.id === f.acaoId)).map(f => ({ membro_id: f.membroId, acao_id: f.acaoId }));
  const forms = readLS(DEMO_FORMS, []).filter(f => f.tipo === "setor" && f.setor === area);
  const respostas = readLS(DEMO_RESP, []).filter(r => forms.some(f => f.id === r.form_id))
    .filter(r => { const dia = new Date(r.enviado_em).toLocaleDateString("sv-SE"); return dia >= de && dia <= ate; })
    .map(({ form_id, respostas: resp, enviado_em }) => ({ form_id, respostas: resp, enviado_em }));
  return { membros, escalas, feedbacks: fbs, formularios: forms, respostas };
}

export async function relatorioDoSetor(area, periodo) {
  const { de, ate } = intervaloDe(periodo);
  const dados = await dadosDoSetor(area, de, ate);
  const escalas = dados.escalas || [];
  const feitas = escalas.filter(e => e.concluida);
  const comFeedback = new Set((dados.feedbacks || []).map(f => `${f.membro_id}:${f.acao_id}`));
  const membros = (dados.membros || []).map(m => {
    const minhas = escalas.filter(e => e.membro_id === m.id);
    const conta = p => minhas.filter(e => e.concluida && e.presenca === p).length;
    const presentes = minhas.filter(e => e.concluida && e.presenca === "presente");
    return {
      ...m,
      escalas: minhas.length,
      presentes: presentes.length,
      faltas: conta("falta"),
      justificadas: conta("justificada"),
      feedbacks: presentes.filter(e => comFeedback.has(`${m.id}:${e.acao_id}`)).length,
    };
  });
  const acoes = [...new Map(escalas.map(e => [e.acao_id, { id: e.acao_id, nome: e.acao_nome, dataISO: e.data, concluida: e.concluida }])).values()]
    .sort((a, b) => b.dataISO.localeCompare(a.dataISO))
    .map(a => ({ ...a, equipe: escalas.filter(e => e.acao_id === a.id).map(e => ({ nome: dados.membros.find(m => m.id === e.membro_id)?.nome || "", presenca: e.presenca })) }));
  const marcadas = feitas.filter(e => e.presenca);
  const presentesTotal = marcadas.filter(e => e.presenca === "presente").length;

  // evaluations of the sector answered in the period (without the names of who answered)
  const respostas = (dados.respostas || []).map(respFromRow);
  const avaliacoes = (dados.formularios || []).map(formFromRow).map(f => {
    const minhas = respostas.filter(r => r.formId === f.id);
    return { form: f, respostas: minhas.length, resumo: resumoDasRespostas(f.perguntas, minhas) };
  }).filter(a => a.respostas > 0);

  return {
    area, periodo, de, ate,
    membros,
    acoes,
    totais: {
      membros: membros.length,
      acoes: acoes.length,
      presenca: marcadas.length ? Math.round((presentesTotal / marcadas.length) * 100) : null,
      faltas: feitas.filter(e => e.presenca === "falta").length,
      feedbacksPendentes: membros.reduce((s, m) => s + (m.presentes - m.feedbacks), 0),
    },
    avaliacoes,
  };
}

// RH, Super Admin and the board see every sector; everyone else only their own.
export const veTodosOsSetores = user => ["super_admin", "rh", "diretoria"].includes(user?.profileId);
