import { supabase } from "@/lib/supabase";

// Recognition of volunteers: badges for actions and for help outside the actions,
// and what the RH caretaker already did about each one (message, certificate, gift...).
// Same functions in both modes: Supabase when configured, an in-memory store in demo mode.
// Everything counts from the AEF Hub on: the system is the starting point.

export const MARCOS = [
  { id: "acao_1", tipo: "acao", n: 1, label: "Primeira ação" },
  { id: "acao_10", tipo: "acao", n: 10, label: "10 ações" },
  { id: "acao_20", tipo: "acao", n: 20, label: "20 ações" },
  { id: "apoio_1", tipo: "apoio", n: 1, label: "Primeiro apoio" },
  { id: "apoio_5", tipo: "apoio", n: 5, label: "5 apoios" },
  { id: "apoio_10", tipo: "apoio", n: 10, label: "10 apoios" },
];
export const marcoInfo = id => MARCOS.find(m => m.id === id) || { id, label: id };

export const TIPOS_APOIO = [
  ["doacao", "Doação ou arrecadação"],
  ["transporte", "Carona ou transporte"],
  ["preparo", "Preparo antes da ação"],
  ["comunicacao", "Arte, foto ou divulgação"],
  ["profissional", "Ajuda profissional"],
  ["outro", "Outro"],
];
export const tipoApoioLabel = id => TIPOS_APOIO.find(([key]) => key === id)?.[1] || "Apoio";

export const ENTREGAS = [
  ["mensagem", "Mensagem"],
  ["certificado", "Certificado"],
  ["brinde", "Brinde"],
  ["camiseta", "Camiseta"],
  ["outro", "Outro"],
];
export const entregaLabel = id => ENTREGAS.find(([key]) => key === id)?.[1] || id;

// Badges reached with these counts, in order.
export const selosDe = ({ acoes = 0, apoios = 0 }) =>
  MARCOS.filter(m => (m.tipo === "acao" ? acoes : apoios) >= m.n);

// The next badge of each kind and how many are missing.
export function proximosSelos({ acoes = 0, apoios = 0 }) {
  return ["acao", "apoio"].map(tipo => {
    const atual = tipo === "acao" ? acoes : apoios;
    const prox = MARCOS.find(m => m.tipo === tipo && m.n > atual);
    return prox ? { ...prox, faltam: prox.n - atual } : null;
  }).filter(Boolean);
}

// ─── Demo store ──────────────────────────────────────────────────────────────
const demo = supabase ? null : { seq: 1, apoios: [], reconhecimentos: [] };

const hoje = () => new Date().toLocaleDateString("sv-SE");

const apoioFromRow = row => ({
  id: row.id, voluntarioId: row.voluntario_id, tipo: row.tipo, descricao: row.descricao || "",
  data: row.data, autorId: row.autor_id, criadoEm: row.criado_em,
});
const recFromRow = row => ({
  id: row.id, voluntarioId: row.voluntario_id, marco: row.marco, entrega: row.entrega,
  observacao: row.observacao || "", feitoPor: row.feito_por, feitoEm: row.feito_em,
});

export async function listApoios(voluntarioId = null) {
  if (demo) {
    return demo.apoios.filter(a => !voluntarioId || a.voluntario_id === voluntarioId).map(apoioFromRow)
      .sort((x, y) => y.data.localeCompare(x.data));
  }
  let query = supabase.from("apoios").select("*").order("data", { ascending: false });
  if (voluntarioId) query = query.eq("voluntario_id", voluntarioId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(apoioFromRow);
}

export async function addApoio({ voluntarioId, tipo, descricao, data }, userId) {
  const row = { voluntario_id: voluntarioId, tipo, descricao: descricao?.trim() || null, data: data || hoje() };
  if (demo) {
    const saved = { id: demo.seq++, autor_id: userId ?? null, criado_em: new Date().toISOString(), ...row };
    demo.apoios.push(saved);
    return apoioFromRow(saved);
  }
  const { data: saved, error } = await supabase.from("apoios").insert(row).select().single();
  if (error) throw error;
  return apoioFromRow(saved);
}

export async function removeApoio(id) {
  if (demo) { demo.apoios = demo.apoios.filter(a => a.id !== id); return; }
  const { error } = await supabase.from("apoios").delete().eq("id", id);
  if (error) throw error;
}

export async function listReconhecimentos(voluntarioId = null) {
  if (demo) {
    return demo.reconhecimentos.filter(r => !voluntarioId || r.voluntario_id === voluntarioId).map(recFromRow)
      .sort((x, y) => y.feitoEm.localeCompare(x.feitoEm));
  }
  let query = supabase.from("reconhecimentos").select("*").order("feito_em", { ascending: false });
  if (voluntarioId) query = query.eq("voluntario_id", voluntarioId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(recFromRow);
}

export async function registrarReconhecimento({ voluntarioId, marco, entrega, observacao }, userId) {
  const row = { voluntario_id: voluntarioId, marco, entrega, observacao: observacao?.trim() || null };
  if (demo) {
    if (demo.reconhecimentos.some(r => r.voluntario_id === voluntarioId && r.marco === marco)) {
      throw Object.assign(new Error("Esse reconhecimento já foi registrado."), { code: "23505" });
    }
    const saved = { id: demo.seq++, feito_por: userId ?? null, feito_em: new Date().toISOString(), ...row };
    demo.reconhecimentos.push(saved);
    return recFromRow(saved);
  }
  const { data, error } = await supabase.from("reconhecimentos").insert(row).select().single();
  if (error) throw error;
  return recFromRow(data);
}

// Badges reached and not yet recognized: only the highest of each kind per volunteer,
// and a badge counts as done when that one or a higher one of the same kind was recognized.
// Penalized volunteers stay out of the queue.
export function pendentesDeReconhecimento(voluntarios, apoios, feitos, idDe) {
  const apoiosPor = apoios.reduce((acc, a) => ({ ...acc, [a.voluntarioId]: (acc[a.voluntarioId] || 0) + 1 }), {});
  const maiorFeito = feitos.reduce((acc, r) => {
    const m = marcoInfo(r.marco);
    const key = `${r.voluntarioId}|${m.tipo}`;
    return { ...acc, [key]: Math.max(acc[key] || 0, m.n || 0) };
  }, {});
  return voluntarios
    .filter(person => person.status !== "penalizado" && !person.penalizado)
    .flatMap(person => {
      const id = idDe(person);
      const selos = selosDe({ acoes: person.actions || 0, apoios: apoiosPor[id] || 0 });
      return ["acao", "apoio"].map(tipo => {
        const maior = selos.filter(m => m.tipo === tipo).pop();
        if (!maior || (maiorFeito[`${id}|${tipo}`] || 0) >= maior.n) return null;
        return { person, voluntarioId: id, marco: maior };
      }).filter(Boolean);
    });
}

// ─── WhatsApp ────────────────────────────────────────────────────────────────
export function mensagemDeReconhecimento(nome, marco) {
  const primeiro = (nome || "").split(" ")[0];
  const textos = {
    acao_1: `Oi, ${primeiro}! Passando para agradecer por ter vindo na sua primeira ação com o Amor em Foco. Foi muito bom ter você com a gente, e esperamos te ver nas próximas! 💛`,
    acao_10: `Oi, ${primeiro}! Você chegou a 10 ações com o Amor em Foco. Obrigado por estar com a gente com tanta constância: o que você faz transforma vidas. 💛`,
    acao_20: `Oi, ${primeiro}! 20 ações com o Amor em Foco! Você é parte do coração desse projeto. Muito obrigado por tudo. 💛`,
    apoio_1: `Oi, ${primeiro}! Obrigado pelo seu apoio ao Amor em Foco. Mesmo dos bastidores, a sua ajuda faz cada ação acontecer. 💛`,
    apoio_5: `Oi, ${primeiro}! Você já apoiou o Amor em Foco 5 vezes. Obrigado por estar sempre por perto: a sua ajuda faz diferença. 💛`,
    apoio_10: `Oi, ${primeiro}! 10 apoios ao Amor em Foco! Muito obrigado por ser essa presença constante nos bastidores. 💛`,
  };
  return textos[marco] || `Oi, ${primeiro}! Muito obrigado por tudo o que você faz pelo Amor em Foco. 💛`;
}

// wa.me link with Brazil's code when the number comes with only DDD + number.
export function whatsappLink(telefone, texto) {
  let digits = (telefone || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  if (digits.length <= 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(texto)}`;
}

// The volunteer's own WhatsApp; the demo sample only has one phone.
export const whatsappDe = person => person.whatsapp || (!person.id ? person.telefone : "") || "";
