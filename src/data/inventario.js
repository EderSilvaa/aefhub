import { supabase } from "@/lib/supabase";

// Inventário: one row per item in public.inventario_itens (the whole item, history included, in "dados").
// Without Supabase (demo mode) it stays in this browser, as before.
export const inventarioDemo = !supabase;
export const INV_STORAGE_KEY = "aef_ops_inventario_v2";

const lerLocal = () => {
  try {
    const salvo = localStorage.getItem(INV_STORAGE_KEY);
    return salvo ? JSON.parse(salvo) : null;
  } catch {
    return null;
  }
};

// demo: the browser's list, or the example items the first time
export async function carregarInventario(exemplo = []) {
  if (inventarioDemo) return lerLocal() || exemplo;
  const { data, error } = await supabase.from("inventario_itens").select("id, dados").order("id");
  if (error) throw error;
  return (data || []).map(r => ({ ...r.dados, id: r.id }));
}

// Items still kept only in this browser from before the Inventário moved to Supabase.
export function inventarioDoAparelho() {
  if (inventarioDemo) return [];
  const lista = lerLocal();
  return Array.isArray(lista) ? lista : [];
}
export function esquecerInventarioDoAparelho() {
  try { localStorage.removeItem(INV_STORAGE_KEY); } catch { /* private mode */ }
}

// Saves what changed between two versions of the list: new or edited items, and removed ones.
export async function salvarMudancas(antes, depois) {
  if (inventarioDemo) {
    try { localStorage.setItem(INV_STORAGE_KEY, JSON.stringify(depois)); } catch { /* private mode */ }
    return;
  }
  const porId = new Map(antes.map(i => [i.id, JSON.stringify(i)]));
  const mudados = depois.filter(i => porId.get(i.id) !== JSON.stringify(i));
  const ficam = new Set(depois.map(i => i.id));
  const saiu = antes.filter(i => !ficam.has(i.id)).map(i => i.id);
  if (mudados.length) {
    const { error } = await supabase.from("inventario_itens").upsert(mudados.map(i => ({ id: i.id, dados: i })));
    if (error) throw error;
  }
  if (saiu.length) {
    const { error } = await supabase.from("inventario_itens").delete().in("id", saiu);
    if (error) throw error;
  }
}

export function inventarioErro(error) {
  if (error?.code === "42P01" || error?.code === "PGRST205") return "O Inventário ainda não foi criado no Supabase: falta rodar o SQL 030.";
  if (error?.code === "42501") return "Seu perfil não pode mexer no Inventário.";
  return "Não foi possível salvar no Inventário. Confira a internet e tente de novo.";
}
