import { supabase } from "@/lib/supabase";
import { getAcao } from "@/data/acoes";

// Relatório Final on the website (amoremfoco.org/transparencia). Only a public version leaves the Hub:
// no names of team or absences, no receipts, no occurrences. The database rebuilds it field by field
// (publicar_no_site, SQL 044) and the site only reads transparencia_do_site().

const demo = !supabase;
const DEMO_KEY = "aef_demo_transparencia";
export const LINK_TRANSPARENCIA = "https://amoremfoco.org/transparencia";
export const podePublicarNoSite = user => ["super_admin", "diretoria", "juridico"].includes(user?.profileId);
export const ehPublicavel = doc => doc?.origem === "relatorio_final" && !!doc.acaoId && doc.vigente && !doc.restrito;

const lerDemo = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch { return {}; } };

// { [acaoId]: { documentoId, publicadoEm, conteudo } }, or null when the database does not have it yet
export async function listPublicacoes() {
  if (demo) return lerDemo();
  const { data, error } = await supabase.from("publicacoes_site").select("acao_id, documento_id, publicado_em, conteudo");
  if (error) {
    if (["42P01", "PGRST205"].includes(error.code)) return null; // SQL 044 not run: the button stays hidden
    throw error;
  }
  return Object.fromEntries(data.map(r => [r.acao_id, { documentoId: r.documento_id, publicadoEm: r.publicado_em, conteudo: r.conteudo }]));
}

const numero = v => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

// What would go to the site, from what the Hub already has
export async function versaoPublica(doc) {
  const acao = await getAcao(doc.acaoId);
  if (!acao) throw new Error("A ação deste relatório não foi encontrada.");
  const rel = acao.relatorio || {};
  const r = doc.dados?.relatorio || {};
  return {
    nome: acao.nome, data: acao.data,
    conteudo: {
      local: acao.local || "", publico: numero(rel.publico), voluntarios: numero(acao.frequencia?.presentes) || null, // 0 = attendance not taken
      resumo: rel.resumo || "", servido: (rel.servido || []).map(s => ({ item: String(s.item || ""), qtd: String(s.qtd ?? "") })),
      receitas: numero(r.receitas), despesas: numero(r.despesas),
    },
  };
}

// Same check as the database
export const temContato = c => {
  const t = JSON.stringify(c);
  return /[\w.-]+@[\w-]+\.[a-z]/i.test(t) || /\(?\d{2}\)?[ ]*9?[ ]?\d{4}[-. ]?\d{4}/.test(t) || /\d{3}\.\d{3}\.\d{3}-\d{2}/.test(t);
};

export async function publicarNoSite(doc, conteudo) {
  if (temContato(conteudo)) throw new Error("O texto tem um telefone, e-mail ou documento. Tire antes de publicar.");
  if (demo) {
    localStorage.setItem(DEMO_KEY, JSON.stringify({ ...lerDemo(), [doc.acaoId]: { documentoId: doc.id, publicadoEm: new Date().toISOString(), conteudo } }));
  } else {
    const { error } = await supabase.rpc("publicar_no_site", { p_documento: doc.id, p_conteudo: conteudo });
    if (error) throw error;
  }
  return listPublicacoes();
}

export async function tirarDoSite(acaoId) {
  if (demo) {
    const { [acaoId]: _, ...resto } = lerDemo();
    localStorage.setItem(DEMO_KEY, JSON.stringify(resto));
  } else {
    const { error } = await supabase.rpc("tirar_do_site", { p_acao: acaoId });
    if (error) throw error;
  }
  return listPublicacoes();
}
