import { supabase } from "@/lib/supabase";
import { ACCESS_PROFILES, DEMO_USERS } from "@/lib/access";
import { ACOES_MOCK } from "@/data/operacoes";
import { volunteers as demoVolunteers } from "@/data/rh";

// Actions, who took part in each one, and the final report.
// Same functions in both modes: Supabase when configured, an in-memory store in demo mode.

const isoToBr = iso => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const brToIso = br => br.split("/").reverse().join("-");
const copy = value => (value == null ? value : JSON.parse(JSON.stringify(value)));

// ─── Demo store ──────────────────────────────────────────────────────────────
const demo = supabase ? null : {
  seq: 1,
  acoes: ACOES_MOCK.map(a => ({
    id: `demo-${a.id}`, nome: a.nome, tipo: a.tipo, data: brToIso(a.data), local: null, status: a.status,
    responsavel_id: DEMO_USERS.find(u => u.name === a.responsavel)?.id ?? null, pop: copy(a.pop),
    publico_atendido: null, servido: null, resumo: null, ocorrencias: null, finalizada_em: null, finalizada_por: null,
    // a Ceia foi aberta dois meses antes: o demo mostra a contagem regressiva
    criado_em: new Date(Date.now() - (a.nome === "Ceia de Natal 2026" ? 60 : 3) * 86400000).toISOString(),
    // a Ação de Saúde já finalizada com público atendido, para o demo mostrar o impacto no Mural
    ...(a.nome === "Ação de Saúde — Guamá" ? { status: "concluída", publico_atendido: 85, finalizada_em: new Date(Date.now() - 2 * 86400000).toISOString(), finalizada_por: 4 } : {}),
    // dois Planos de Ação já enviados (um atrasado), para o demo mostrar as notificações de parecer
    ...({ "Ceia de Natal 2026": 6, "Café de Rua": 1 }[a.nome] != null ? { plano: {}, plano_status: "enviado", plano_enviado_em: new Date(Date.now() - { "Ceia de Natal 2026": 6, "Café de Rua": 1 }[a.nome] * 86400000).toISOString() } : {}),
  })),
  participacoes: [],
  feedbacks: [],
  ocorrencias: [],
  avaliacoes: [],
};
// demo: some post-action notes, so the volunteers' automatic tags show up
if (demo) {
  const dias = n => new Date(Date.now() - n * 86400000).toISOString();
  const acaoId = demo.acoes[0]?.id;
  demo.ocorrencias.push(
    { id: 9001, voluntario_id: "(91) 98123-4502", acao_id: acaoId, tipo: "atraso", descricao: "Chegou 40 min depois do combinado", status: "encerrada", autor_id: 4, criado_em: dias(40) },
    { id: 9002, voluntario_id: "(91) 98123-4502", acao_id: acaoId, tipo: "atraso", descricao: "Atrasou de novo na montagem", status: "aberta", autor_id: 4, criado_em: dias(10) },
    { id: 9003, voluntario_id: "(91) 98123-4501", acao_id: acaoId, tipo: "destaque", descricao: "Organizou a fila sozinha e acolheu todo mundo", status: "encerrada", autor_id: 4, criado_em: dias(12) },
  );
  const notas = (n, extra) => Object.fromEntries(["pontualidade", "comprometimento", "trabalho_equipe", "comunicacao", "postura", "orientacoes"].map(k => [k, extra[k] ?? n]));
  demo.avaliacoes.push(
    { id: 9101, acao_id: acaoId, voluntario_id: "(91) 98123-4503", autor_id: 4, observacao: null, criado_em: dias(30), ...notas(5, {}) },
    { id: 9102, acao_id: acaoId, voluntario_id: "(91) 98123-4503", autor_id: 1, observacao: null, criado_em: dias(9), ...notas(5, { comunicacao: 4 }) },
  );
}
const PART_RESUMO = ["papel", "presenca", "coordena", "membro_id"];
const demoRow = a => ({
  ...copy(a),
  participacoes: demo.participacoes.filter(p => p.acao_id === a.id).map(p => Object.fromEntries(PART_RESUMO.map(k => [k, p[k]]))),
});
const demoFail = (message, code = "P0001") => Object.assign(new Error(message), { code });

// ─── Team names (members of the organization) ────────────────────────────────
let equipeCache = null;

export async function listEquipe() {
  if (demo) {
    // demo: Rebeca completes 3 years today and it is Camila's birthday, so the Mural shows both
    const hoje = new Date();
    const desde = { 1: "2019-03-15", 7: `${hoje.getFullYear() - 3}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}` };
    // demo "last seen": a little while ago for some, yesterday and last week for others
    const visto = { 1: 3, 2: 47, 4: 60 * 20, 6: 60 * 26, 7: 60 * 24 * 6 };
    equipeCache = DEMO_USERS.map(u => ({ id: u.id, nome: u.name, cargo: u.position || "", area: ACCESS_PROFILES[u.profileId]?.department || "", fotoUrl: localStorage.getItem(`aef_demo_foto_${u.id}`) || null, noAmorDesde: desde[u.id] || null, aniversario: u.id === 2 ? `${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}` : null,
      vistoEm: visto[u.id] ? new Date(Date.now() - visto[u.id] * 60000).toISOString() : null }));
    return equipeCache;
  }
  // foto_url comes with SQL 022, no_amor_desde with 024 and visto_em with 036; older databases still load the basic list
  let { data, error } = await supabase.from("equipe").select("id, nome, cargo, area, foto_url, no_amor_desde, aniversario, visto_em").order("nome");
  if (error) ({ data, error } = await supabase.from("equipe").select("id, nome, cargo, area, foto_url, no_amor_desde, aniversario").order("nome"));
  if (error) ({ data, error } = await supabase.from("equipe").select("id, nome, cargo, area, foto_url, no_amor_desde").order("nome"));
  if (error) ({ data, error } = await supabase.from("equipe").select("id, nome, cargo, area, foto_url").order("nome"));
  if (error) ({ data, error } = await supabase.from("equipe").select("id, nome, cargo, area").order("nome"));
  if (error) throw error;
  equipeCache = data.map(m => ({ ...m, cargo: m.cargo || "", area: m.area || "", fotoUrl: m.foto_url || null, noAmorDesde: m.no_amor_desde || null, aniversario: m.aniversario || null, vistoEm: m.visto_em || null }));
  return equipeCache;
}

const nomeMembro = id => equipeCache?.find(m => m.id === id)?.nome || "";

// ─── Actions ─────────────────────────────────────────────────────────────────
// Status follows the date: before the day it is planning, from the day on it is
// under way, and only finishing it (the coordination) makes it concluded.
const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const statusDaAcao = (status, dataISO) => status === "concluída" || status === "cancelada" ? status : dataISO && dataISO <= hojeISO() ? "em andamento" : "planejamento";

function fromRow(row) {
  const parts = row.participacoes || [];
  const vols = parts.filter(p => p.papel === "voluntario");
  const orgs = parts.filter(p => p.papel === "organizador");
  return {
    id: row.id,
    nome: row.nome,
    tipo: row.tipo,
    dataISO: row.data,
    data: isoToBr(row.data),
    local: row.local || "",
    status: statusDaAcao(row.status, row.data),
    criadoEm: row.criado_em || null,
    criadoPor: row.criado_por || null,
    cancelamento: row.status === "cancelada" ? { motivo: row.cancelada_motivo || "", em: row.cancelada_em, por: nomeMembro(row.cancelada_por) } : null,
    responsavelId: row.responsavel_id,
    responsavel: nomeMembro(row.responsavel_id),
    // who leads: the coordination marked on the team, or the single responsible of older actions
    responsaveis: (() => {
      const coord = orgs.filter(p => p.coordena).map(p => nomeMembro(p.membro_id)).filter(Boolean);
      return coord.length ? coord : [nomeMembro(row.responsavel_id)].filter(Boolean);
    })(),
    pop: row.pop || null,
    inscricoesAbertas: !!row.inscricoes_abertas,
    inscricoesFechadasEm: row.inscricoes_fechadas_em || null,
    descricaoPublica: row.descricao_publica || "",
    capaPath: row.capa_path || "",
    formulario: row.formulario || null,
    sorteio: row.sorteio || null,
    plano: row.plano || null,
    planoStatus: row.plano_status || "rascunho",
    planoParecer: row.plano_parecer || "",
    planoEnviadoEm: row.plano_enviado_em || null,
    planoAvaliadoPor: nomeMembro(row.plano_avaliado_por),
    planoAvaliadoEm: row.plano_avaliado_em || null,
    voluntarios: parts.filter(p => p.papel === "voluntario").length,
    organizadores: orgs.length,
    coordenacao: orgs.filter(p => p.coordena).map(p => p.membro_id),
    organizadoresIds: orgs.map(p => p.membro_id),
    presencaOrganizadores: orgs.map(p => ({ membroId: p.membro_id, presenca: p.presenca || null })),
    frequencia: {
      presentes: vols.filter(p => p.presenca === "presente").length,
      faltas: vols.filter(p => p.presenca === "falta").length,
      justificadas: vols.filter(p => p.presenca === "justificada").length,
      organizadorPresente: orgs.some(p => p.presenca === "presente"),
    },
    relatorio: row.finalizada_em ? {
      publico: row.publico_atendido,
      servido: row.servido || [],
      resumo: row.resumo || "",
      ocorrencias: row.ocorrencias || "",
      finalizadaEm: row.finalizada_em,
      finalizadaPor: nomeMembro(row.finalizada_por),
    } : null,
  };
}

const ACAO_SELECT = `*, participacoes(${PART_RESUMO.join(", ")})`;

export async function listAcoes() {
  if (!equipeCache) await listEquipe();
  if (demo) return demo.acoes.map(demoRow).map(fromRow).sort((a, b) => b.dataISO.localeCompare(a.dataISO));
  const { data, error } = await supabase.from("acoes").select(ACAO_SELECT).order("data", { ascending: false });
  if (error) throw error;
  return data.map(fromRow);
}

export async function getAcao(id) {
  if (demo) return fromRow(demoRow(demo.acoes.find(a => a.id === id)));
  const { data, error } = await supabase.from("acoes").select(ACAO_SELECT).eq("id", id).single();
  if (error) throw error;
  return fromRow(data);
}

export async function createAcao({ nome, tipo, data, local, responsavelId, pop }) {
  const fields = { nome: nome.trim(), tipo, data, local: local?.trim() || null, responsavel_id: responsavelId || null, pop: pop || null };
  if (demo) {
    const row = { id: `demo-n${demo.seq++}`, criado_em: new Date().toISOString(), local: null, status: "planejamento", publico_atendido: null, servido: null, resumo: null, ocorrencias: null, finalizada_em: null, finalizada_por: null, ...fields };
    demo.acoes.push(row);
    return fromRow(demoRow(row));
  }
  const { data: row, error } = await supabase.from("acoes").insert(fields).select(ACAO_SELECT).single();
  if (error) throw error;
  return fromRow(row);
}

// Open actions only: pop, status (planejamento / em andamento), responsavel_id, nome, data, local,
// the public sign-up settings (inscricoes_abertas*, descricao_publica, capa_path, formulario), the team draw (sorteio)
// and the Plano de Ação answers and status (plano, plano_status: rascunho or enviado; the review goes through avaliarPlano).
export async function updateAcao(id, fields) {
  if (demo) {
    const row = demo.acoes.find(a => a.id === id);
    if (row.status === "concluída") throw demoFail("Esta ação já foi finalizada.", "42501");
    Object.assign(row, copy(fields));
    return fromRow(demoRow(row));
  }
  const { data, error } = await supabase.from("acoes").update(fields).eq("id", id).select(ACAO_SELECT).single();
  if (error) throw error;
  return fromRow(data);
}

// Changes the POP on top of the version saved right now, not the one on this screen,
// so two people marking tasks or adding names at the same time don't erase each other.
export async function mudarPop(id, mudar) {
  if (demo) {
    const row = demo.acoes.find(a => a.id === id);
    return updateAcao(id, { pop: mudar(copy(row.pop)) });
  }
  const { data, error } = await supabase.from("acoes").select("pop").eq("id", id).single();
  if (error) throw error;
  return updateAcao(id, { pop: mudar(data.pop) });
}

// ─── Who takes part ──────────────────────────────────────────────────────────
const partFromRow = p => ({
  id: p.id,
  papel: p.papel,
  coordena: !!p.coordena,
  presenca: p.presenca || null,
  presencaCapacitacao: p.presenca_capacitacao || null,
  observacao: p.observacao || "",
  voluntarioId: p.voluntario_id || null,
  membroId: p.membro_id || null,
});

export async function listParticipacoes(acaoId) {
  if (demo) return demo.participacoes.filter(p => p.acao_id === acaoId).map(partFromRow);
  const { data, error } = await supabase.from("participacoes").select("*").eq("acao_id", acaoId).order("criado_em");
  if (error) throw error;
  return data.map(partFromRow);
}

// one of voluntarioId / membroId; members join as organizers, volunteers as volunteers
export async function addParticipacao(acaoId, { voluntarioId = null, membroId = null }) {
  const fields = { acao_id: acaoId, voluntario_id: voluntarioId, membro_id: membroId, papel: membroId ? "organizador" : "voluntario" };
  if (demo) {
    const dup = demo.participacoes.some(p => p.acao_id === acaoId && ((voluntarioId && p.voluntario_id === voluntarioId) || (membroId && p.membro_id === membroId)));
    if (dup) throw demoFail("dup", "23505");
    const row = { id: demo.seq++, presenca: null, observacao: null, coordena: false, ...fields };
    demo.participacoes.push(row);
    return partFromRow(row);
  }
  const { data, error } = await supabase.from("participacoes").insert(fields).select().single();
  if (error) throw error;
  return partFromRow(data);
}

// Organizers: coordination (the 2 to 4 who lead and decide) or support.
// Attendance taken during the action (Equipe tab, on the day); finishing the action confirms it.
export async function setPresenca(id, presenca) {
  if (demo) {
    const row = demo.participacoes.find(p => p.id === id);
    row.presenca = presenca;
    return partFromRow(row);
  }
  const { data, error } = await supabase.from("participacoes").update({ presenca }).eq("id", id).select().single();
  if (error) throw error;
  return partFromRow(data);
}

// roll call at the training (capacitação), kept apart from the day's attendance
export async function setPresencaCapacitacao(id, presenca) {
  if (demo) {
    const row = demo.participacoes.find(p => p.id === id);
    row.presenca_capacitacao = presenca;
    return partFromRow(row);
  }
  const { data, error } = await supabase.from("participacoes").update({ presenca_capacitacao: presenca }).eq("id", id).select().single();
  if (error) throw error;
  return partFromRow(data);
}

export async function setCoordena(id, coordena) {
  if (demo) {
    const row = demo.participacoes.find(p => p.id === id);
    row.coordena = coordena;
    return partFromRow(row);
  }
  const { data, error } = await supabase.from("participacoes").update({ coordena }).eq("id", id).select().single();
  if (error) throw error;
  return partFromRow(data);
}

export async function removeParticipacao(id) {
  if (demo) {
    demo.participacoes = demo.participacoes.filter(p => p.id !== id);
    return;
  }
  const { error } = await supabase.from("participacoes").delete().eq("id", id);
  if (error) throw error;
}

// ─── Finish and reopen ───────────────────────────────────────────────────────
// presencas: [{ id, presenca, observacao }]; relatorio: { publico, servido, resumo, ocorrencias }
export async function finalizarAcao(acaoId, presencas, relatorio, userId) {
  const publico = relatorio.publico === "" || relatorio.publico == null ? null : Number(relatorio.publico);
  if (demo) {
    const row = demo.acoes.find(a => a.id === acaoId);
    if (row.status === "concluída") throw demoFail("Esta ação já foi finalizada.");
    const coord = demo.participacoes.filter(p => p.acao_id === acaoId && p.coordena).map(p => p.membro_id);
    const superAdmin = DEMO_USERS.find(u => u.id === userId)?.profileId === "super_admin";
    if (coord.length && !coord.includes(userId) && !superAdmin) throw demoFail("Só quem coordena a ação pode finalizar.", "42501");
    presencas.forEach(x => {
      const p = demo.participacoes.find(item => item.id === x.id && item.acao_id === acaoId);
      if (p) Object.assign(p, { presenca: x.presenca, observacao: x.observacao || null });
    });
    if (demo.participacoes.some(p => p.acao_id === acaoId && !p.presenca)) throw demoFail("Marque a presença de todo mundo antes de finalizar.");
    Object.assign(row, {
      status: "concluída", publico_atendido: publico, servido: copy(relatorio.servido), resumo: relatorio.resumo || null,
      ocorrencias: relatorio.ocorrencias || null, finalizada_em: new Date().toISOString(), finalizada_por: userId ?? null,
    });
    return getAcao(acaoId);
  }
  const { error } = await supabase.rpc("finalizar_acao", {
    p_acao: acaoId,
    p_presencas: presencas.map(x => ({ id: x.id, presenca: x.presenca, observacao: x.observacao || "" })),
    p_publico: publico,
    p_servido: relatorio.servido,
    p_resumo: relatorio.resumo || "",
    p_ocorrencias: relatorio.ocorrencias || "",
  });
  if (error) throw error;
  return getAcao(acaoId);
}

// the action did not happen: closed as "cancelada", with what happened (coordination or Operações)
export async function cancelarAcao(acaoId, motivo, userId) {
  if (demo) {
    const row = demo.acoes.find(a => a.id === acaoId);
    if (["concluída", "cancelada"].includes(row.status)) throw demoFail("Esta ação já foi encerrada.");
    if (motivo.trim().length < 10) throw demoFail("Explique em uma frase o que houve.");
    Object.assign(row, { status: "cancelada", cancelada_motivo: motivo.trim(), cancelada_em: new Date().toISOString(), cancelada_por: userId ?? null });
    return getAcao(acaoId);
  }
  const { error } = await supabase.rpc("cancelar_acao", { p_acao: acaoId, p_motivo: motivo });
  if (error) throw error;
  return getAcao(acaoId);
}

export async function reabrirAcao(acaoId) {
  if (demo) {
    Object.assign(demo.acoes.find(a => a.id === acaoId), { status: "em andamento", finalizada_em: null, finalizada_por: null, cancelada_motivo: null, cancelada_em: null, cancelada_por: null });
    return getAcao(acaoId);
  }
  const { error } = await supabase.rpc("reabrir_acao", { p_acao: acaoId });
  if (error) throw error;
  return getAcao(acaoId);
}

// ─── History ─────────────────────────────────────────────────────────────────
// Per volunteer: actions done, absences (all and last 12 months), last action.
function resumoDe(rows) {
  const out = {};
  const limite = new Date();
  limite.setFullYear(limite.getFullYear() - 1);
  const limiteISO = limite.toISOString().slice(0, 10);
  rows.forEach(({ voluntarioId, presenca, acao }) => {
    if (acao.status !== "concluída") return;
    const r = out[voluntarioId] || (out[voluntarioId] = { acoesFeitas: 0, faltas: 0, faltas12m: 0, ultimaAcao: "", ultimaAcaoData: "" });
    if (presenca === "presente") {
      r.acoesFeitas += 1;
      if (acao.data > r.ultimaAcaoData) { r.ultimaAcao = acao.nome; r.ultimaAcaoData = acao.data; }
    }
    if (presenca === "falta") {
      r.faltas += 1;
      if (acao.data >= limiteISO) r.faltas12m += 1;
    }
  });
  return out;
}

export async function listResumoVoluntarios() {
  if (demo) {
    return resumoDe(demo.participacoes.filter(p => p.voluntario_id).map(p => ({
      voluntarioId: p.voluntario_id, presenca: p.presenca, acao: demo.acoes.find(a => a.id === p.acao_id),
    })));
  }
  const { data, error } = await supabase.from("voluntarios_resumo").select("*");
  if (error) throw error;
  return Object.fromEntries(data.map(r => [r.voluntario_id, {
    acoesFeitas: r.acoes_feitas, faltas: r.faltas, faltas12m: r.faltas_12m, ultimaAcao: r.ultima_acao || "", ultimaAcaoData: r.ultima_acao_data || "",
  }]));
}

const histFromRow = (p, a) => ({
  acaoId: a.id, nome: a.nome, tipo: a.tipo, dataISO: a.data, data: isoToBr(a.data), status: statusDaAcao(a.status, a.data), papel: p.papel, presenca: p.presenca || null,
  relatorio: a.finalizada_em ? { finalizadaEm: a.finalizada_em } : null,
});
const byDateDesc = (x, y) => y.dataISO.localeCompare(x.dataISO);

async function historico(column, id) {
  if (demo) {
    return demo.participacoes.filter(p => p[column] === id)
      .map(p => histFromRow(p, demo.acoes.find(a => a.id === p.acao_id))).sort(byDateDesc);
  }
  const { data, error } = await supabase.from("participacoes").select("papel, presenca, acoes(id, nome, tipo, data, status, finalizada_em)").eq(column, id);
  if (error) throw error;
  return data.filter(p => p.acoes).map(p => histFromRow(p, p.acoes)).sort(byDateDesc);
}

export const historicoVoluntario = id => historico("voluntario_id", id);
export const historicoMembro = id => historico("membro_id", id);

// ─── After the action: organizers' feedback and notes about volunteers ───────
export const FEEDBACK_DIAS = 7;
export const feedbackAberto = acao => acao.status === "concluída" && !!acao.relatorio
  && Date.now() - new Date(acao.relatorio.finalizadaEm).getTime() < FEEDBACK_DIAS * 86400000;

const fbFromRow = f => ({ id: f.id, acaoId: f.acao_id, membroId: f.membro_id, autor: nomeMembro(f.membro_id), texto: f.texto, criadoEm: f.criado_em });

export async function listFeedbacks(acaoId = null) {
  if (!equipeCache) await listEquipe();
  if (demo) return demo.feedbacks.filter(f => !acaoId || f.acao_id === acaoId).map(fbFromRow);
  let query = supabase.from("feedbacks_acao").select("*").order("criado_em", { ascending: false });
  if (acaoId) query = query.eq("acao_id", acaoId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(fbFromRow);
}

// one per organizer and action; saving again replaces the text
export async function saveFeedback(acaoId, texto, userId) {
  const clean = texto.trim();
  if (demo) {
    let row = demo.feedbacks.find(f => f.acao_id === acaoId && f.membro_id === userId);
    if (!row) { row = { id: demo.seq++, acao_id: acaoId, membro_id: userId, criado_em: new Date().toISOString() }; demo.feedbacks.unshift(row); }
    row.texto = clean;
    return fbFromRow(row);
  }
  const { data, error } = await supabase.from("feedbacks_acao")
    .upsert({ acao_id: acaoId, membro_id: userId, texto: clean }, { onConflict: "acao_id,membro_id" }).select().single();
  if (error) throw error;
  return fbFromRow(data);
}

// ─── Organizers rate each volunteer after the action (1 to 5, blank = not observed) ──
export const CRITERIOS_AVALIACAO = [
  ["pontualidade", "Pontualidade"],
  ["comprometimento", "Comprometimento"],
  ["trabalho_equipe", "Trabalho em equipe"],
  ["comunicacao", "Comunicação"],
  ["postura", "Postura"],
  ["orientacoes", "Cumprimento das orientações"],
  ["proatividade", "Proatividade"],
];
export const mediaDasNotas = notas => {
  const vals = Object.values(notas || {}).filter(n => typeof n === "number");
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
};
const avFromRow = r => ({
  id: r.id, acaoId: r.acao_id, voluntarioId: r.voluntario_id, autorId: r.autor_id, autor: nomeMembro(r.autor_id),
  notas: Object.fromEntries(CRITERIOS_AVALIACAO.map(([k]) => [k, r[k] ?? null])), observacao: r.observacao || "", criadoEm: r.criado_em,
});

export async function listAvaliacoes({ acaoId = null, autorId = null } = {}) {
  if (!equipeCache) await listEquipe();
  if (demo) return demo.avaliacoes.filter(a => (!acaoId || a.acao_id === acaoId) && (!autorId || a.autor_id === autorId)).map(avFromRow);
  let query = supabase.from("avaliacoes_voluntario").select("*").order("criado_em", { ascending: false });
  if (acaoId) query = query.eq("acao_id", acaoId);
  if (autorId) query = query.eq("autor_id", autorId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(avFromRow);
}

// lista: [{ voluntarioId, notas: { criterio: 1..5 | null }, observacao }]; one per organizer, action and volunteer
export async function salvarAvaliacoes(acaoId, lista, userId) {
  if (!lista.length) return [];
  const rows = lista.map(a => ({
    acao_id: acaoId, voluntario_id: a.voluntarioId, autor_id: userId,
    ...Object.fromEntries(CRITERIOS_AVALIACAO.map(([k]) => [k, a.notas[k] ?? null])),
    observacao: a.observacao?.trim() || null, atualizado_em: new Date().toISOString(),
  }));
  if (demo) {
    return rows.map(r => {
      let row = demo.avaliacoes.find(a => a.acao_id === acaoId && a.voluntario_id === r.voluntario_id && a.autor_id === userId);
      if (!row) { row = { id: demo.seq++, criado_em: new Date().toISOString() }; demo.avaliacoes.unshift(row); }
      Object.assign(row, r);
      return avFromRow(row);
    });
  }
  const { data, error } = await supabase.from("avaliacoes_voluntario")
    .upsert(rows, { onConflict: "acao_id,voluntario_id,autor_id" }).select();
  if (error) throw error;
  return data.map(avFromRow);
}

export const TIPOS_REGISTRO = [
  ["atraso", "Atraso", "amber"],
  ["comportamento", "Comportamento", "red"],
  ["saiu_antes", "Saiu antes", "amber"],
  ["problema", "Problema ou acidente", "red"],
  ["outro", "Outro", "neutral"],
  ["destaque", "Destaque", "green"],
];
export const tipoRegistro = id => TIPOS_REGISTRO.find(([key]) => key === id) || TIPOS_REGISTRO.find(([key]) => key === "outro");
// a note about the action as a whole (accident, something went wrong) has no volunteer
export const TIPOS_DA_ACAO = ["problema", "comportamento", "outro"];
export const registroNegativo = tipo => tipo !== "destaque";

const ocFromRow = o => ({
  id: o.id, voluntarioId: o.voluntario_id, acaoId: o.acao_id, acaoNome: o.acoes?.nome || "", tipo: o.tipo, descricao: o.descricao || "",
  status: o.status, providencia: o.providencia || "", autor: nomeMembro(o.autor_id), criadoEm: o.criado_em,
});

export async function listOcorrencias(voluntarioId = null) {
  if (!equipeCache) await listEquipe();
  if (demo) {
    return demo.ocorrencias.filter(o => !voluntarioId || o.voluntario_id === voluntarioId)
      .map(o => ocFromRow({ ...o, acoes: demo.acoes.find(a => a.id === o.acao_id) }));
  }
  let query = supabase.from("ocorrencias").select("*, acoes(nome)").order("criado_em", { ascending: false });
  if (voluntarioId) query = query.eq("voluntario_id", voluntarioId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(ocFromRow);
}

// registros: [{ voluntarioId (null = the action as a whole), acaoId, tipo, descricao }]; highlights start closed, the rest open for RH
export async function addOcorrencias(registros, userId) {
  if (!registros.length) return [];
  const rows = registros.map(r => ({
    voluntario_id: r.voluntarioId || null, acao_id: r.acaoId || null, tipo: r.tipo, descricao: r.descricao?.trim() || null,
    status: r.tipo === "destaque" ? "encerrada" : "aberta",
  }));
  if (demo) {
    const now = new Date().toISOString();
    const added = rows.map(r => ({ id: demo.seq++, providencia: null, autor_id: userId, criado_em: now, ...r }));
    demo.ocorrencias.unshift(...added);
    return added.map(o => ocFromRow({ ...o, acoes: demo.acoes.find(a => a.id === o.acao_id) }));
  }
  const { data, error } = await supabase.from("ocorrencias").insert(rows).select("*, acoes(nome)");
  if (error) throw error;
  return data.map(ocFromRow);
}

export async function updateOcorrencia(id, fields) {
  if (demo) {
    const row = demo.ocorrencias.find(o => o.id === id);
    Object.assign(row, fields);
    return ocFromRow({ ...row, acoes: demo.acoes.find(a => a.id === row.acao_id) });
  }
  const { data, error } = await supabase.from("ocorrencias").update(fields).eq("id", id).select("*, acoes(nome)").single();
  if (error) throw error;
  return ocFromRow(data);
}

// Volunteers of one action, for organizers who cannot read the whole base.
export async function voluntariosDaAcao(acaoId) {
  if (demo) {
    return demo.participacoes.filter(p => p.acao_id === acaoId && p.voluntario_id).map(p => ({
      id: p.voluntario_id, nome: demoVolunteers.find(v => (v.id || v.telefone) === p.voluntario_id)?.name || "Voluntário",
    }));
  }
  const { data, error } = await supabase.rpc("voluntarios_da_acao", { p_acao: acaoId });
  if (error) throw error;
  return data;
}

export function acaoErrorMessage(error) {
  if (error) console.error("[acoes]", error);
  // a column, table or function the app expects is missing: an SQL file was not run yet
  if (["42703", "42P01", "42883", "PGRST200", "PGRST202", "PGRST204", "PGRST205"].includes(error?.code)) {
    return "O banco está desatualizado: falta rodar o último arquivo SQL no Supabase.";
  }
  if (error?.code === "42501" || error?.code === "PGRST116") return "Seu perfil não pode alterar esta ação.";
  if (error?.code === "23505") return "Essa pessoa já está na ação.";
  if (error?.code === "P0001" || error?.code === "P0002") return error.message;
  return "Não foi possível salvar. Tente de novo.";
}

// Database volunteers have an id; the demo sample is keyed by phone.
export const volId = person => person.id || person.telefone;
