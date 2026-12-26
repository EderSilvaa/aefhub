import { supabase } from "@/lib/supabase";
import { ACOES_MOCK } from "@/data/operacoes";
import { volunteers as demoVolunteers } from "@/data/rh";
import { shrinkPhoto } from "@/data/voluntarios";
import { formatarTelefone, soDigitos } from "@/lib/format";

// Sign-ups for an action through its public page, and the team draw saved with the action.
// The database side already exists: columns on acoes (inscricoes_abertas, descricao_publica,
// capa_path, formulario, sorteio), the inscricoes table, and the acao_publica / inscrever_na_acao
// functions (the latter links the sign-up to the volunteer by WhatsApp, or by name when the old
// record has no WhatsApp yet, and fills it in).
// In demo mode everything lives in this browser's localStorage, so the public page opened in
// another tab sees the same data.

const demo = !supabase;
const DEMO_CFG = id => `aef_demo_insc_cfg_${id}`;
const DEMO_LIST = "aef_demo_inscricoes";
const DEMO_SORTEIO = id => `aef_demo_sorteio_${id}`;
const readLS = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } };
const writeLS = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full storage: the screen keeps its state */ } };
const fail = (message, code = "P0001") => Object.assign(new Error(message), { code });

export const EXPERIENCIA_OPCOES = [
  { id: "cafe_rua", label: "Sim, já participei de Café de Rua" },
  { id: "outra_acao", label: "Sim, já participei de outro tipo de ação" },
  { id: "primeira_vez", label: "É a minha primeira vez" },
];
const experienciaLabel = id => ({ cafe_rua: "Já foi no Café de Rua", outra_acao: "Já foi em outra ação" }[id] || "");

export const GENERO_OPCOES = [
  ["feminino", "Feminino"],
  ["masculino", "Masculino"],
  ["outro", "Outro"],
  ["prefiro_nao_dizer", "Prefiro não dizer"],
];

// Extra questions per action (acoes.formulario.perguntas). The database checks the answers.
export const TIPOS_PERGUNTA = [
  ["curta", "Resposta curta (uma linha)"],
  ["texto", "Resposta longa"],
  ["simnao", "Sim ou não"],
  ["uma", "Escolher uma opção"],
  ["varias", "Escolher várias opções"],
];
export const tipoPerguntaLabel = id => TIPOS_PERGUNTA.find(([key]) => key === id)?.[1] || "Pergunta";
export const chaveNome = t => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

// Sign-ups that look like the same person: same name, same phone without the leading 9,
// or same birth date and first name. Returns a Set of sign-up ids.
export function possiveisRepetidos(lista) {
  const ids = new Set();
  const marcar = chave => {
    const grupos = new Map();
    lista.forEach(i => { const k = chave(i); if (k) grupos.set(k, [...(grupos.get(k) || []), i.id]); });
    grupos.forEach(g => { if (g.length > 1) g.forEach(id => ids.add(id)); });
  };
  marcar(i => chaveNome(i.nome));
  marcar(i => { const d = (i.telefone || "").replace(/\D/g, ""); return d.length >= 8 ? d.slice(-8) : ""; });
  marcar(i => (i.nascimento ? `${i.nascimento}|${chaveNome(i.nome).split(" ")[0]}` : ""));
  return ids;
}

export const ehEscrita = tipo => tipo === "texto" || tipo === "curta";
export const perguntasDe = formulario => (Array.isArray(formulario?.perguntas) ? formulario.perguntas : []);

export const idadeDe = nascimentoISO => {
  if (!nascimentoISO) return null;
  const [y, m, d] = nascimentoISO.split("-").map(Number);
  const hoje = new Date();
  let anos = hoje.getFullYear() - y;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos--;
  return anos;
};

export const linkDeInscricao = acaoId => `${window.location.origin}/inscricao/${acaoId}`;

const capaUrl = path => {
  if (!path) return "";
  if (demo || path.startsWith("data:") || path.startsWith("http")) return path;
  return supabase.storage.from("acoes-capas").getPublicUrl(path).data.publicUrl;
};

// ─── Settings (open/closed, description, cover, questions) ───────────────────
// Sign-ups can be set to close by themselves at a time (formulario.fechaEm, ISO).
export const fechaEmDe = cfg => cfg?.formulario?.fechaEm || "";
export const passouDoFechamento = cfg => !!fechaEmDe(cfg) && new Date(fechaEmDe(cfg)) <= new Date();
export const estaAberta = cfg => !!cfg?.abertas && !passouDoFechamento(cfg);
export const fechouSozinha = cfg => !!cfg?.abertas && passouDoFechamento(cfg);
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const DIAS_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

// Ready-to-send WhatsApp message for the group: name, when, where, the page's description, the closing time and the link.
// *text* is bold on WhatsApp.
export function mensagemConvite(acao, config, link) {
  const [d, m, y] = (acao.data || "").split("/").map(Number);
  const dia = d && m && y ? `${DIAS_LONGOS[new Date(y, m - 1, d).getDay()]}, ${acao.data}` : acao.data;
  const horario = config.formulario?.horario;
  const fecha = fechaEmDe(config);
  const linhas = [`❤️ *Inscrições abertas: ${(acao.nome || "").trim()}*`, ""];
  if (dia) linhas.push(`📅 ${dia}`);
  if (horario) linhas.push(`⏰ ${horario.replace(":", "h")}`);
  if (acao.local) linhas.push(`📍 ${acao.local.trim()}`);
  const desc = (config.descricao || "").trim();
  if (desc) linhas.push("", desc);
  if (fecha) linhas.push("", `⏳ Inscrições até ${quandoFecha(fecha)}`);
  linhas.push("", "👉 Inscreva-se pelo link:", link);
  return linhas.join("\n");
}
// "sex, 12/12 às 18h" (18h30 when there are minutes)
export function quandoFecha(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const hora = `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, "0") : ""}`;
  return `${DIAS_CURTOS[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} às ${hora}`;
}

export function configDe(acao) {
  if (demo) {
    const cfg = { abertas: false, descricao: "", capaPath: "", formulario: null, ...readLS(DEMO_CFG(acao.id), {}) };
    return { ...cfg, capa: capaUrl(cfg.capaPath) };
  }
  return {
    abertas: !!acao.inscricoesAbertas,
    descricao: acao.descricaoPublica || "",
    capaPath: acao.capaPath || "",
    capa: capaUrl(acao.capaPath),
    formulario: acao.formulario || null,
  };
}

// When the sign-ups closed: at the set time (fechaEm) or by hand (Fechar), the earliest of the two.
// null while still open or when they never had a closing.
export function fechamentoDe(acao) {
  const cfg = configDe(acao);
  const fechaEm = cfg.formulario?.fechaEm;
  const auto = fechaEm && new Date(fechaEm) <= new Date() ? fechaEm : null;
  const mao = !cfg.abertas && acao.inscricoesFechadasEm ? acao.inscricoesFechadasEm : null;
  return [auto, mao].filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0] || null;
}

// How many sign-ups each action has: { [acaoId]: n }.
export async function contarInscritos(acaoIds) {
  if (!acaoIds.length) return {};
  let rows;
  if (demo) rows = readLS(DEMO_LIST, []).filter(i => acaoIds.includes(i.acao_id));
  else {
    const { data, error } = await supabase.from("inscricoes").select("acao_id").in("acao_id", acaoIds);
    if (error) throw error;
    rows = data;
  }
  const contagem = Object.fromEntries(acaoIds.map(id => [id, 0]));
  rows.forEach(r => { contagem[r.acao_id] = (contagem[r.acao_id] || 0) + 1; });
  return contagem;
}

// Returns the new settings and the updated action (online it goes through updateAcao).
export async function salvarConfig(acao, mudancas, updateAcao) {
  const atual = configDe(acao);
  const proximo = { ...atual, ...mudancas };
  proximo.capa = capaUrl(proximo.capaPath);
  if (demo) {
    const { capa, ...guardar } = proximo; // eslint-disable-line no-unused-vars
    writeLS(DEMO_CFG(acao.id), guardar);
    return { config: proximo, acao };
  }
  const fields = {
    inscricoes_abertas: proximo.abertas,
    descricao_publica: proximo.descricao.trim() || null,
    capa_path: proximo.capaPath || null,
    formulario: perguntasDe(proximo.formulario).length || proximo.formulario?.horario || proximo.formulario?.fechaEm ? proximo.formulario : null,
  };
  if (mudancas.abertas === true && !atual.abertas) fields.inscricoes_abertas_em = new Date().toISOString();
  if (mudancas.abertas === false && atual.abertas) fields.inscricoes_fechadas_em = new Date().toISOString();
  const atualizada = await updateAcao(acao.id, fields);
  return { config: proximo, acao: atualizada };
}

// Uploads the cover and returns its path in the bucket (a data URL in demo mode).
export async function enviarCapa(acaoId, file) {
  const blob = await shrinkPhoto(file, 1200);
  if (demo) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      reader.readAsDataURL(blob);
    });
  }
  const path = `${acaoId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from("acoes-capas").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return path;
}

// ─── Sign-ups (inside the app) ───────────────────────────────────────────────
// name, phone and the rest live on the volunteer record; the sign-up keeps the answers.
const inscFromRow = row => {
  const v = row.voluntarios || {};
  return {
    id: row.id,
    acaoId: row.acao_id,
    voluntarioId: row.voluntario_id || null,
    nome: v.nome || "Voluntário",
    idade: idadeDe(v.nascimento) ?? v.idade_cadastro ?? null,
    nascimento: v.nascimento || "",
    genero: v.genero || "",
    telefone: formatarTelefone(v.whatsapp),
    emergencia: v.contato_emergencia || "",
    experiencia: row.experiencia,
    novato: row.experiencia === "primeira_vez",
    ultimaAcao: experienciaLabel(row.experiencia),
    autorizaImagem: !!row.autoriza_imagem,
    respostas: row.respostas || {},
    penalizado: v.status === "penalizado",
    inscritoEm: row.inscrito_em,
  };
};

export async function listInscricoes(acaoId) {
  if (demo) return readLS(DEMO_LIST, []).filter(i => i.acao_id === acaoId).map(inscFromRow);
  const { data, error } = await supabase.from("inscricoes")
    .select("*, voluntarios(nome, whatsapp, contato_emergencia, nascimento, genero, idade_cadastro, status)")
    .eq("acao_id", acaoId).order("inscrito_em");
  if (error) throw error;
  return data.map(inscFromRow);
}

export async function removerInscricao(id) {
  if (demo) { writeLS(DEMO_LIST, readLS(DEMO_LIST, []).filter(i => i.id !== id)); return; }
  const { error } = await supabase.from("inscricoes").delete().eq("id", id);
  if (error) throw error;
}

// ─── Public page (no login) ──────────────────────────────────────────────────
export async function getAcaoPublica(acaoId) {
  if (demo) {
    const mock = ACOES_MOCK.find(a => `demo-${a.id}` === acaoId);
    if (!mock) return null;
    const cfg = configDe({ id: acaoId });
    return {
      nome: mock.nome, tipo: mock.tipo, data: mock.data, local: mock.local || "", horario: cfg.formulario?.horario || "", fechaEm: fechaEmDe(cfg), descricao: cfg.descricao, capa: cfg.capa,
      aberta: estaAberta(cfg) && mock.status !== "concluída", concluida: mock.status === "concluída", perguntas: perguntasDe(cfg.formulario),
    };
  }
  const { data, error } = await supabase.rpc("acao_publica", { p_acao: acaoId });
  if (error) {
    if (error.code === "22P02") return null; // not a valid id
    throw error;
  }
  const row = data?.[0];
  if (!row) return null;
  return {
    nome: row.nome, tipo: row.tipo, data: row.data.split("-").reverse().join("/"), local: row.local || "", horario: row.formulario?.horario || "", fechaEm: row.formulario?.fechaEm || "",
    descricao: row.descricao || "", capa: capaUrl(row.capa_path), aberta: !!row.abertas, concluida: !!row.concluida,
    perguntas: perguntasDe(row.formulario),
  };
}

// form: { nome, telefone, nascimento (yyyy-mm-dd), genero, emergencia, experiencia, autorizaImagem, respostas }
// Resolves "ok" or "ja_inscrito".
export async function inscrever(acaoId, form) {
  if (demo) {
    const acao = await getAcaoPublica(acaoId);
    if (!acao?.aberta) throw fail("As inscrições desta ação estão fechadas.");
    if (acao.fechaEm && new Date(acao.fechaEm) <= new Date()) throw fail("As inscrições desta ação estão fechadas.");
    let tel = soDigitos(form.telefone).replace(/^55(?=\d{10,11}$)/, "");
    if (tel.length === 10 && "6789".includes(tel[2])) tel = `${tel.slice(0, 2)}9${tel.slice(2)}`;
    const vol = demoVolunteers.find(v => soDigitos(v.telefone) === tel);
    const voluntarioId = vol ? vol.telefone : `demo-tel-${tel}`;
    const lista = readLS(DEMO_LIST, []);
    if (lista.some(i => i.acao_id === acaoId && (i.voluntario_id === voluntarioId
      || (i.voluntarios?.nascimento === form.nascimento && chaveNome(i.voluntarios?.nome) === chaveNome(form.nome))))) return "ja_inscrito";
    lista.push({
      id: Date.now(), acao_id: acaoId, voluntario_id: voluntarioId, experiencia: form.experiencia,
      autoriza_imagem: !!form.autorizaImagem, respostas: form.respostas || {}, inscrito_em: new Date().toISOString(),
      voluntarios: { nome: form.nome.trim(), whatsapp: tel, contato_emergencia: form.emergencia.trim(), nascimento: form.nascimento, genero: form.genero, status: vol?.penalizado ? "penalizado" : "novo" },
    });
    writeLS(DEMO_LIST, lista);
    return "ok";
  }
  const { data, error } = await supabase.rpc("inscrever_na_acao", {
    p_acao: acaoId, p_nome: form.nome, p_whatsapp: form.telefone, p_nascimento: form.nascimento, p_genero: form.genero,
    p_emergencia: form.emergencia, p_experiencia: form.experiencia, p_autoriza_imagem: !!form.autorizaImagem, p_respostas: form.respostas || {},
  });
  if (error) throw error;
  return data;
}

// ─── Quick sign-up ("Já me inscrevi antes") ──────────────────────────────────
// WhatsApp + birth date find the record. The database answers only "achei", "nao_achei" or "espere"
// (too many wrong tries): no personal data ever comes back to this page.
const telDemo = t => { const d = soDigitos(t).replace(/^55(?=\d{10,11}$)/, ""); return d.length === 10 && "6789".includes(d[2]) ? `${d.slice(0, 2)}9${d.slice(2)}` : d; };
const fichaDemo = (telefone, nascimento) => readLS(DEMO_LIST, []).map(i => i.voluntarios).find(v => v?.whatsapp === telDemo(telefone) && v.nascimento === nascimento);

export async function conferirInscricaoRapida(acaoId, { telefone, nascimento }) {
  if (demo) return fichaDemo(telefone, nascimento) ? "achei" : "nao_achei";
  const { data, error } = await supabase.rpc("conferir_inscricao_rapida", { p_acao: acaoId, p_whatsapp: telefone, p_nascimento: nascimento });
  if (error) throw error;
  return data;
}

// Resolves "ok", "ja_inscrito", "nao_achei" or "espere".
export async function inscreverRapido(acaoId, form) {
  if (demo) {
    const v = fichaDemo(form.telefone, form.nascimento);
    return v ? inscrever(acaoId, { ...form, nome: v.nome, genero: v.genero, emergencia: v.contato_emergencia }) : "nao_achei";
  }
  const { data, error } = await supabase.rpc("inscrever_rapido", {
    p_acao: acaoId, p_whatsapp: form.telefone, p_nascimento: form.nascimento, p_experiencia: form.experiencia,
    p_autoriza_imagem: !!form.autorizaImagem, p_respostas: form.respostas || {},
  });
  if (error) throw error;
  return data;
}

export function inscricaoErrorMessage(error) {
  if (error?.code === "P0001") return error.message;
  if (["PGRST202", "42883"].includes(error?.code)) return "As inscrições ainda não estão disponíveis. Tente de novo mais tarde.";
  return "Não foi possível enviar sua inscrição. Confira sua internet e tente de novo.";
}

// ─── Team draw ───────────────────────────────────────────────────────────────
export function sorteioDe(acao) {
  if (demo) return readLS(DEMO_SORTEIO(acao.id), null);
  return acao.sorteio || null;
}

export async function salvarSorteio(acao, sorteio, updateAcao) {
  if (demo) { writeLS(DEMO_SORTEIO(acao.id), sorteio); return acao; }
  return updateAcao(acao.id, { sorteio });
}
