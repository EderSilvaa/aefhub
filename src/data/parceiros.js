import { supabase } from "@/lib/supabase";

// Companies and partners of the Rede (RH). Demo mode keeps them in this browser, starting with the site's list.
export const PARCEIRO_STATUS = {
  referencia: { label: "Empresa Referência", tone: "green" },
  ativa: { label: "Parceria ativa", tone: "blue" },
  historico: { label: "Já caminhou com a gente", tone: "neutral" },
};

const DEMO_KEY = "aef_demo_parceiros";
const site = (nome, segmento, status, contribuicao, link) => ({ nome, segmento, status, contribuicao, desde: status === "referencia" ? 2026 : null, link });
const DEMO_SEED = [
  site("Supermercado Econômico", "Alimentação", "referencia", "Patrocinadora master da 2ª edição da Corrida em Foco.", "https://www.instagram.com/economicoficial/"),
  site("Prisma OOH", "Serviços", "referencia", "Patrocinadora master da 2ª edição da Corrida em Foco.", "https://prismapaineis.com.br/"),
  site("Estrela D'Alva", "Alimentação", "referencia", "Doou toda a água para a 2ª edição da Corrida em Foco.", "https://www.instagram.com/bebaestreladalva/"),
  site("Radio Point", "Rádios comunicadores", "referencia", null, "http://www.radiopointmotorola.com.br/"),
  site("Silnave", "Navegação fluvial", "referencia", null, "https://www.instagram.com/silnavebr/"),
  site("Puralis", "Farmácia de manipulação", "referencia", null, "https://www.instagram.com/puralisfarmacia/"),
  site("Arcoar", "Arquitetura", "referencia", null, "https://www.instagram.com/arcoar.arquitetura/"),
  site("Ester Teti", "Malharia", "referencia", null, null),
  site("Bar Teodoro", "Bar", "referencia", null, "https://www.instagram.com/obarteodoro/"),
  site("BellaMax", "Cosméticos", "referencia", null, "https://www.instagram.com/bellamaxdelivery/"),
  site("Alchemy", null, "referencia", null, null),
  site("Nara Camisetas", "Camisetas", "referencia", null, null),
  site("Xerfan Advocacia", "Advocacia", "historico", null, null),
  site("Fella Clothing", null, "historico", null, null),
  site("Centro Ocular", "Saúde", "historico", null, null),
  site("Flamboyant", null, "historico", null, null),
  site("Track & Field", null, "historico", null, null),
  site("GPX Investimentos", "Investimentos", "historico", null, null),
  site("Natú Beauty Center", "Beleza", "historico", null, null),
  site("Cimed", "Farmacêutica", "historico", null, null),
  site("Eccoa Saúde", "Saúde", "historico", null, null),
].map((p, i) => ({ id: i + 1, contato: null, telefone: null, email: null, observacoes: null, ...p }));

const fromRow = row => ({
  id: row.id,
  nome: row.nome,
  segmento: row.segmento || "",
  status: row.status,
  contribuicao: row.contribuicao || "",
  desde: row.desde || "",
  contato: row.contato || "",
  telefone: row.telefone || "",
  email: row.email || "",
  link: row.link || "",
  observacoes: row.observacoes || "",
});

const lerDemo = () => {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || DEMO_SEED; } catch { return DEMO_SEED; }
};
const gravarDemo = rows => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(rows)); } catch { /* full storage */ } };
const porNome = (a, b) => a.nome.localeCompare(b.nome);

export async function listParceiros() {
  if (!supabase) return lerDemo().map(fromRow).sort(porNome);
  const { data, error } = await supabase.from("parceiros").select("*").order("nome");
  if (error) throw error;
  return data.map(fromRow);
}

// draft: { id?, nome, segmento, status, contribuicao, desde, contato, telefone, email, link, observacoes }
export async function salvarParceiro(draft) {
  const ano = parseInt(draft.desde, 10);
  const campos = {
    nome: draft.nome.trim().replace(/\s+/g, " "),
    segmento: draft.segmento?.trim() || null,
    status: draft.status || "ativa",
    contribuicao: draft.contribuicao?.trim() || null,
    desde: Number.isFinite(ano) ? ano : null,
    contato: draft.contato?.trim() || null,
    telefone: draft.telefone?.trim() || null,
    email: draft.email?.trim().toLowerCase() || null,
    link: draft.link?.trim() || null,
    observacoes: draft.observacoes?.trim() || null,
  };
  if (!supabase) {
    const rows = lerDemo();
    if (rows.some(r => r.id !== draft.id && r.nome.toLowerCase() === campos.nome.toLowerCase())) throw { code: "23505" };
    const salvo = draft.id ? { ...rows.find(r => r.id === draft.id), ...campos } : { id: Date.now(), ...campos };
    gravarDemo(draft.id ? rows.map(r => (r.id === draft.id ? salvo : r)) : [...rows, salvo]);
    return fromRow(salvo);
  }
  const query = draft.id
    ? supabase.from("parceiros").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", draft.id)
    : supabase.from("parceiros").insert(campos);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return fromRow(data);
}

export function parceiroErrorMessage(error) {
  if (error) console.error("[parceiros]", error);
  if (["42P01", "PGRST205"].includes(error?.code)) return "O banco está desatualizado: falta rodar o arquivo 014_parceiros.sql no Supabase.";
  if (error?.code === "23505") return "Já existe uma empresa com esse nome.";
  if (error?.code === "23514") return "Confira o ano em \"Desde\".";
  if (error?.code === "42501" || error?.code === "PGRST116" || /row-level security/i.test(error?.message || "")) return "Só RH e Super Admin podem cadastrar empresas.";
  return "Não foi possível salvar. Tente de novo.";
}
