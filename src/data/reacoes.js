import { supabase } from "@/lib/supabase";

// Reações (❤️) nas atividades do Mural. "alvo" é o id da atividade no Mural.
// Supabase quando configurado; no modo demonstração, uma lista na memória.

const demo = supabase ? null : { reacoes: [{ alvo: "avi-demo-a1", membro_id: 2, criado_em: new Date().toISOString() }, { alvo: "avi-demo-a1", membro_id: 4, criado_em: new Date().toISOString() }] };

export async function listReacoes() {
  const rows = demo ? demo.reacoes : await (async () => {
    const { data, error } = await supabase.from("reacoes").select("alvo, membro_id").order("criado_em", { ascending: false }).limit(3000);
    if (error) throw error;
    return data;
  })();
  const porAlvo = {};
  for (const r of rows) (porAlvo[r.alvo] ||= []).push(Number(r.membro_id));
  return porAlvo;
}

export async function reagir(alvo, user, ligar) {
  if (demo) {
    demo.reacoes = demo.reacoes.filter(r => !(r.alvo === alvo && r.membro_id === user?.id));
    if (ligar) demo.reacoes.push({ alvo, membro_id: user?.id, criado_em: new Date().toISOString() });
    return;
  }
  const { error } = ligar
    ? await supabase.from("reacoes").insert({ alvo, membro_id: user?.id })
    : await supabase.from("reacoes").delete().eq("alvo", alvo).eq("membro_id", user?.id);
  if (error && error.code !== "23505") throw error; // 23505: already liked (double tap)
}
