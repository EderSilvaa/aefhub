import { supabase } from "@/lib/supabase";

// People who filled the Doação or Parceria form on the website (SQL 047). The site only sends; the list
// has donors' phones, so only these profiles see it (same rule in the database: ve_contatos_site).
export const veContatosSite = user => ["super_admin", "diretoria", "financeiro", "rh"].includes(user?.profileId);

export const CONTATO_SITUACAO = {
  novo: { label: "Novo", tone: "red" },
  conversa: { label: "Em conversa", tone: "blue" },
  resolvido: { label: "Resolvido", tone: "green" },
};

const DEMO_KEY = "aef_demo_contatos_site";
const haDias = dias => new Date(Date.now() - dias * 864e5).toISOString();
const demoSeed = () => [
  { id: "c1", formulario: "parceria", nome: "Pessoa Exemplo Um", empresa: "Empresa Exemplo", telefone: "91900000001", email: "contato@empresa.exemplo", interesse: "Dia do Bem (voluntariado corporativo)", mensagem: "Queremos levar nossa equipe para uma ação no primeiro semestre.", situacao: "novo", criado_em: haDias(1) },
  { id: "c2", formulario: "doacao", nome: "Pessoa Exemplo Dois", empresa: null, telefone: "91900000002", email: null, interesse: "Doação mensal", mensagem: null, situacao: "novo", criado_em: haDias(3) },
  { id: "c3", formulario: "doacao", nome: "Pessoa Exemplo Três", empresa: null, telefone: "91900000003", email: null, interesse: "Doação pontual", mensagem: null, situacao: "resolvido", criado_em: haDias(20) },
];
const lerDemo = () => {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || demoSeed(); } catch { return demoSeed(); }
};
const gravarDemo = rows => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(rows)); } catch { /* full storage */ } };

const fromRow = row => ({
  id: row.id,
  formulario: row.formulario,
  nome: row.nome,
  empresa: row.empresa || "",
  telefone: row.telefone,
  email: row.email || "",
  interesse: row.interesse || "",
  mensagem: row.mensagem || "",
  situacao: row.situacao,
  criadoEm: row.criado_em,
});

export async function listContatosSite() {
  if (!supabase) return lerDemo().map(fromRow);
  const { data, error } = await supabase.from("contatos_site").select("*").order("criado_em", { ascending: false }).limit(500);
  if (error) throw error;
  return data.map(fromRow);
}

export async function mudarSituacaoContato(id, situacao) {
  if (!supabase) { gravarDemo(lerDemo().map(r => (r.id === id ? { ...r, situacao } : r))); return; }
  const { error } = await supabase.from("contatos_site").update({ situacao, atualizado_em: new Date().toISOString() }).eq("id", id).select("id").single();
  if (error) throw error;
}

export async function apagarContatoSite(id) {
  if (!supabase) { gravarDemo(lerDemo().filter(r => r.id !== id)); return; }
  const { error } = await supabase.from("contatos_site").delete().eq("id", id).select("id").single();
  if (error) throw error;
}

export function contatoSiteErrorMessage(error) {
  if (error) console.error("[contatos do site]", error);
  if (["42P01", "PGRST205"].includes(error?.code)) return "O banco está desatualizado: falta rodar o arquivo 047_contatos_do_site.sql no Supabase.";
  if (["42501", "PGRST116"].includes(error?.code)) return "Só a Diretoria, o Financeiro, o RH e o Super Admin cuidam desses contatos.";
  return "Não foi possível agora. Tente de novo.";
}
