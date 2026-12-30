import { supabase } from "@/lib/supabase";

// Can Claude (the "mcp" connector) create things in this person's name? Each member decides, here in the Hub (SQL 045).
// null = never answered. In demo mode it stays in this browser.
const DEMO_KEY = "aef_demo_claude_cria";

export async function lerPermissaoClaude() {
  if (!supabase) { try { return JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { return null; } }
  const { data, error } = await supabase.from("claude_permissoes").select("pode_criar").maybeSingle();
  if (error) throw error;
  return data ? data.pode_criar : null;
}

export async function salvarPermissaoClaude(podeCriar, membroId) {
  if (!supabase) { try { localStorage.setItem(DEMO_KEY, JSON.stringify(podeCriar)); } catch { /* private mode */ } return; }
  const { error } = await supabase.from("claude_permissoes").upsert({ membro_id: membroId, pode_criar: podeCriar, mudou_em: new Date().toISOString() });
  if (error) throw error;
}

const DEMO_CRIACOES = [{ id: 1, tipo: "pedido_marketing", titulo: "Arte do Café de Rua", criado_em: "2026-12-29T15:00:00Z" }];
export const TIPO_CRIADO = { pedido_marketing: "Pedido ao Marketing", aviso: "Aviso", acao: "Ação", plano: "Rascunho de plano" };

// The last things Claude created for this person
export async function minhasCriacoesClaude(membroId) {
  if (!supabase) return DEMO_CRIACOES;
  const { data, error } = await supabase.from("claude_criacoes").select("id, tipo, titulo, criado_em").eq("membro_id", membroId).order("criado_em", { ascending: false }).limit(5);
  if (error) throw error;
  return data;
}
