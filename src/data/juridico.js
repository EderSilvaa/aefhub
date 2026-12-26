import { supabase } from "@/lib/supabase";
import { formatSize } from "@/lib/format";

// Documentos: the organization's files, open to every member. The files go to the private
// "juridico" bucket and the details to the documentos table; leituras records who opened
// each one and who confirmed reading the required ones.
// Rules (enforced by the database, mirrored here only to hide buttons):
//   read: every member; restricted documents only Diretoria, Jurídico and Super Admin
//   send: every member · edit / new version: who sent it, Jurídico and Super Admin
//   delete: Jurídico and Super Admin
// In demo mode everything lives in this browser's localStorage, starting from a few samples.

const demo = !supabase;
const BUCKET = "juridico";
const DEMO_KEY = "aef_demo_juridico";
const DEMO_LEITURAS = "aef_demo_leituras";
export const MAX_BYTES = 20 * 1024 * 1024;

export const JURIDICO_CATEGORIAS = [
  { id: "regimentos", label: "Regimentos & Manuais" },
  { id: "acoes", label: "Planos & Relatórios de ação" },
  { id: "certidoes", label: "Certidões Obrigatórias" },
  { id: "estatuto", label: "Estatuto & Atas" },
  { id: "cnpj", label: "CNPJ & Receita" },
  { id: "contratos", label: "Contratos" },
  { id: "declaracoes", label: "Declarações" },
  { id: "parcerias", label: "Parcerias & Convênios" },
  { id: "outros", label: "Outros" },
];

// ─── Who can do what (the database has the final word) ───────────────────────
export const gestorDocumentos = user => ["super_admin", "juridico"].includes(user?.profileId);
export const veRestritos = user => ["super_admin", "diretoria", "juridico"].includes(user?.profileId);
export const podeEditar = (doc, user) => gestorDocumentos(user) || (doc.enviadoPor != null && doc.enviadoPor === user?.id);
export const podeApagar = user => gestorDocumentos(user);
export const podeFixar = user => ["super_admin", "diretoria", "juridico"].includes(user?.profileId);
// Fixed documents first (latest pin on top), then the newest
export const ordemDosDocumentos = (a, b) =>
  (b.vigente && b.fixadoEm ? b.fixadoEm : "").localeCompare(a.vigente && a.fixadoEm ? a.fixadoEm : "") || (b.enviadoEm || "").localeCompare(a.enviadoEm || "");

// ─── Demo store ──────────────────────────────────────────────────────────────
const isoEmDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const DEMO_SEED = [
  { id: 1, nome: "Estatuto Social AEF.pdf", categoria: "estatuto", tamanho: 421888, enviado_em: "2024-01-12T12:00:00Z", responsavel: "Diretoria", vigente: true, enviado_por: 1 },
  { id: 2, nome: "Cartão CNPJ 2025.pdf", categoria: "cnpj", tamanho: 100352, enviado_em: "2025-02-03T12:00:00Z", responsavel: "Financeiro", vigente: true, enviado_por: 2 },
  { id: 3, nome: "Regimento Interno.pdf", categoria: "regimentos", tamanho: 258355, enviado_em: "2026-11-20T12:00:00Z", responsavel: "Diretoria", vigente: true, obrigatorio: true, enviado_por: 1 },
  { id: 4, nome: "Certidão Negativa Receita Federal.pdf", categoria: "certidoes", tamanho: 83968, enviado_em: "2025-03-10T12:00:00Z", responsavel: "Financeiro", vigente: true, validade: isoEmDias(18), enviado_por: 2 },
  { id: 5, nome: "Certidão Regularidade FGTS.pdf", categoria: "certidoes", tamanho: 65536, enviado_em: "2025-02-01T12:00:00Z", responsavel: "Financeiro", vigente: true, validade: isoEmDias(-12), enviado_por: 2 },
  { id: 6, nome: "Contrato de parceria (minuta).pdf", categoria: "contratos", tamanho: 120000, enviado_em: "2026-10-02T12:00:00Z", responsavel: "Jurídico", vigente: true, restrito: true, enviado_por: 6 },
  { id: 7, nome: "Estatuto Social AEF — versão 2019.pdf", categoria: "estatuto", tamanho: 397312, enviado_em: "2019-05-08T12:00:00Z", responsavel: "Diretoria", vigente: false, enviado_por: 1 },
  { id: 8, nome: "Relatório Final — Ação de Saúde — Guamá (19/04/2025).pdf", categoria: "acoes", tamanho: 61440, enviado_em: "2025-04-28T12:00:00Z", responsavel: "Flavia Moraes", vigente: true, enviado_por: 4,
    origem: "relatorio_final", acao_id: "demo-2", dados: { relatorio: { receitas: 1200, despesas: 1080.5, materiais: "Sobraram 2 caixas de luvas, devolvidas ao estoque.", licoes: "Chegar uma hora antes para montar as mesas." } } },
];
const DEMO_LEITURAS_SEED = [
  { documento_id: 3, membro_id: 2, lido_em: "2026-11-21T12:00:00Z", confirmado_em: "2026-11-21T12:00:00Z" },
  { documento_id: 3, membro_id: 3, lido_em: "2026-11-22T12:00:00Z", confirmado_em: null },
  { documento_id: 1, membro_id: 4, lido_em: "2026-11-23T12:00:00Z", confirmado_em: null },
];
const readLS = (key, seed) => { try { return JSON.parse(localStorage.getItem(key) || "null") ?? seed; } catch { return seed; } };
const writeLS = (key, rows) => {
  try { localStorage.setItem(key, JSON.stringify(rows)); } catch { throw new Error("No modo demonstração só cabem arquivos pequenos."); }
};
let demoUser = null; // demo mode has no database session: the screen tells us who is using it
export const definirUsuarioDemo = user => { demoUser = user; };

const fromRow = row => ({
  id: row.id,
  nome: row.nome,
  categoria: row.categoria,
  validade: row.validade || null,
  responsavel: row.responsavel || "",
  vigente: row.vigente !== false,
  restrito: !!row.restrito,
  obrigatorio: !!row.obrigatorio,
  fixadoEm: row.fixado_em || null,
  versaoDe: row.versao_de || null,
  origem: row.origem || "upload",
  acaoId: row.acao_id || null,
  dados: row.dados || null,
  path: row.arquivo_path || null,
  tipo: row.tipo || "",
  tamanho: row.tamanho ? formatSize(row.tamanho) : "",
  bytes: row.tamanho || 0,
  data: row.enviado_em ? new Date(row.enviado_em).toLocaleDateString("pt-BR") : "",
  enviadoEm: row.enviado_em,
  enviadoPor: row.enviado_por ?? null,
  atualizadoPor: row.atualizado_por ?? null,
  atualizadoEm: row.atualizado_em || null,
  conteudo: row.conteudo || null, // demo only
});

// An action's plan is one document: the file sent to the Financeiro, then the PDF with the review.
// Only the newest one counts as current; the earlier ones show as old versions (nothing is deleted).
const DO_PLANO = ["plano_arquivo", "plano_acao"];
export const ehDoPlano = doc => DO_PLANO.includes(doc.origem) && !!doc.acaoId;
function umPorPlano(docs) {
  const atual = {};
  for (const d of docs) {
    if (!d.vigente || !ehDoPlano(d)) continue;
    if (!atual[d.acaoId] || new Date(d.enviadoEm) > new Date(atual[d.acaoId].enviadoEm)) atual[d.acaoId] = d;
  }
  return docs.map(d => (d.vigente && ehDoPlano(d) && atual[d.acaoId] !== d ? { ...d, vigente: false } : d));
}

export async function listDocumentos() {
  if (demo) {
    return umPorPlano(readLS(DEMO_KEY, DEMO_SEED).filter(r => !r.restrito || veRestritos(demoUser)).map(fromRow))
      .sort(ordemDosDocumentos);
  }
  const { data, error } = await supabase.from("documentos").select("*").order("enviado_em", { ascending: false });
  if (error) throw error;
  return umPorPlano(data.map(fromRow)).sort(ordemDosDocumentos);
}

// Pin or unpin for everyone (Super Admin, Diretoria, Jurídico). Returns the pin time or null.
export async function fixarDocumento(id, fixar) {
  if (demo) {
    if (!podeFixar(demoUser)) throw new Error("Só a Diretoria e o Jurídico fixam documentos.");
    const quando = fixar ? new Date().toISOString() : null;
    writeLS(DEMO_KEY, readLS(DEMO_KEY, DEMO_SEED).map(r => (r.id === id ? { ...r, fixado_em: quando } : r)));
    return quando;
  }
  const { data, error } = await supabase.rpc("fixar_documento", { doc_id: id, fixar });
  if (error) throw error;
  return data || null;
}

// Keeps the original name for people; the stored path only uses safe characters.
const nomeSeguro = nome => nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").slice(-80);
const lerComoDataUrl = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

// extra: { categoria, responsavel, nome, restrito, obrigatorio, validade, versaoDe, origem, acaoId, dados }
export async function enviarDocumento(file, extra = {}) {
  const nome = extra.nome || file.name;
  if (file.size > MAX_BYTES) throw new Error(`"${nome}" tem mais de 20 MB.`);
  const campos = {
    nome, categoria: extra.categoria || "outros", responsavel: extra.responsavel || null, restrito: !!extra.restrito,
    obrigatorio: !!extra.obrigatorio, validade: extra.validade || null, versao_de: extra.versaoDe || null,
    origem: extra.origem || "upload", acao_id: extra.acaoId || null, dados: extra.dados || null,
    ...(extra.fixadoEm ? { fixado_em: extra.fixadoEm } : {}),
    tipo: file.type || null, tamanho: file.size,
  };
  if (demo) {
    const row = { id: Date.now() + Math.random(), vigente: true, enviado_em: new Date().toISOString(), enviado_por: demoUser?.id ?? null, ...campos, conteudo: await lerComoDataUrl(file) };
    writeLS(DEMO_KEY, [row, ...readLS(DEMO_KEY, DEMO_SEED)]);
    return fromRow(row);
  }
  const path = `${new Date().getFullYear()}/${Date.now()}-${nomeSeguro(nome)}`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (upErr) throw upErr;
  const { data, error } = await supabase.from("documentos").insert({ ...campos, arquivo_path: path }).select().single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]); // no orphan file when the row fails
    throw error;
  }
  return fromRow(data);
}

// A new file for the same document: the new one keeps the details, the old one goes to the history.
export async function novaVersao(doc, file) {
  const nova = await enviarDocumento(file, {
    nome: file.name, categoria: doc.categoria, responsavel: doc.responsavel, restrito: doc.restrito, obrigatorio: doc.obrigatorio,
    validade: doc.validade, versaoDe: doc.id, origem: doc.origem, acaoId: doc.acaoId, fixadoEm: doc.fixadoEm, // a pinned document stays pinned
  });
  const antiga = await atualizarDocumento(doc.id, { ...doc, vigente: false, desafixar: !!doc.fixadoEm });
  return { nova, antiga };
}

export async function atualizarDocumento(id, { categoria, validade, responsavel, vigente, restrito, obrigatorio, desafixar = false }) {
  const fields = {
    categoria, validade: validade || null, responsavel: responsavel?.trim() || null, vigente: vigente !== false,
    restrito: !!restrito, obrigatorio: !!obrigatorio,
    ...(desafixar ? { fixado_em: null } : {}),
  };
  if (demo) {
    const rows = readLS(DEMO_KEY, DEMO_SEED).map(r => (r.id === id ? { ...r, ...fields, atualizado_por: demoUser?.id ?? null, atualizado_em: new Date().toISOString() } : r));
    writeLS(DEMO_KEY, rows);
    return fromRow(rows.find(r => r.id === id));
  }
  const { data, error } = await supabase.from("documentos").update(fields).eq("id", id).select().single();
  if (error) throw error;
  return fromRow(data);
}

export async function removerDocumento(doc) {
  if (demo) { writeLS(DEMO_KEY, readLS(DEMO_KEY, DEMO_SEED).filter(r => r.id !== doc.id)); return; }
  const { error } = await supabase.from("documentos").delete().eq("id", doc.id);
  if (error) throw error;
  if (doc.path) await supabase.storage.from(BUCKET).remove([doc.path]);
}

// A link to open or download the file, valid for one hour. null when there is no file.
export async function linkDocumento(doc, { baixar = false } = {}) {
  if (demo) return doc.conteudo || null;
  if (!doc.path) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.path, 3600, baixar ? { download: doc.nome } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

// ─── Who read ────────────────────────────────────────────────────────────────
const leituraFromRow = r => ({ documentoId: r.documento_id, membroId: r.membro_id, lidoEm: r.lido_em, confirmadoEm: r.confirmado_em || null });

export async function listLeituras() {
  if (demo) return readLS(DEMO_LEITURAS, DEMO_LEITURAS_SEED).map(leituraFromRow);
  const { data, error } = await supabase.from("leituras").select("*");
  if (error) throw error;
  return data.map(leituraFromRow);
}

// Opening a document records the reading once; confirmar = "Li e estou ciente".
export async function registrarLeitura(documentoId, membroId, { confirmar = false } = {}) {
  const agora = new Date().toISOString();
  if (demo) {
    const rows = readLS(DEMO_LEITURAS, DEMO_LEITURAS_SEED);
    const atual = rows.find(r => r.documento_id === documentoId && r.membro_id === membroId);
    if (atual) { if (confirmar && !atual.confirmado_em) atual.confirmado_em = agora; }
    else rows.push({ documento_id: documentoId, membro_id: membroId, lido_em: agora, confirmado_em: confirmar ? agora : null });
    writeLS(DEMO_LEITURAS, rows);
    return leituraFromRow(rows.find(r => r.documento_id === documentoId && r.membro_id === membroId));
  }
  const { error: insErr } = await supabase.from("leituras").upsert({ documento_id: documentoId, membro_id: membroId }, { onConflict: "documento_id,membro_id", ignoreDuplicates: true });
  if (insErr) throw insErr;
  if (confirmar) {
    const { error } = await supabase.from("leituras").update({ confirmado_em: agora }).eq("documento_id", documentoId).eq("membro_id", membroId).is("confirmado_em", null);
    if (error) throw error;
  }
  const { data, error } = await supabase.from("leituras").select("*").eq("documento_id", documentoId).eq("membro_id", membroId).single();
  if (error) throw error;
  return leituraFromRow(data);
}

export function juridicoErrorMessage(error) {
  if (error) console.error("[documentos]", error);
  if (error?.code === "PGRST202" || /fixado_em/.test(error?.message || "")) return "Para fixar documentos falta rodar o arquivo 032_documento_fixado.sql no Supabase.";
  if (["42P01", "PGRST205", "42703", "PGRST204"].includes(error?.code) || /bucket not found/i.test(error?.message || "")) {
    return "O banco está desatualizado: falta rodar o arquivo 010_documentos.sql no Supabase.";
  }
  if (error?.code === "42501" || error?.statusCode === "403" || /row-level security/i.test(error?.message || "")) {
    return "Seu perfil não pode fazer isso neste documento.";
  }
  if (error?.code === "P0001") return error.message;
  if (error?.message && !error.code) return error.message;
  return "Não foi possível concluir. Tente de novo.";
}
