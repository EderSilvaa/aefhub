import { supabase } from "@/lib/supabase";

// Avisos no Mural: qualquer membro escreve; pode fixar no topo por alguns dias.
// Supabase quando configurado; no modo demonstração, uma lista na memória.

const horas = h => new Date(Date.now() + h * 3600000).toISOString();

const demo = supabase ? null : {
  avisos: [{
    id: "demo-a1",
    texto: "Pessoal, a reunião geral de dezembro é sábado (13/12) às 16h, na sede. Quem não puder ir avisa no grupo!",
    fixado_ate: horas(24 * 4),
    criado_por: 7,
    criado_em: horas(-5),
  }],
};

const fromRow = r => ({
  id: r.id,
  texto: r.texto,
  fixadoAte: r.fixado_ate,
  fixado: !!r.fixado_ate && new Date(r.fixado_ate).getTime() > Date.now(),
  criadoPor: r.criado_por == null ? null : Number(r.criado_por),
  criadoEm: r.criado_em,
});

export async function listAvisos() {
  if (demo) return demo.avisos.map(fromRow).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const { data, error } = await supabase.from("avisos").select("*").order("criado_em", { ascending: false }).limit(40);
  if (error) throw error;
  return data.map(fromRow);
}

export async function criarAviso({ texto, fixarDias }, user) {
  const fixado_ate = fixarDias ? horas(fixarDias * 24) : null;
  if (demo) {
    demo.avisos.push({ id: `demo-a${Date.now()}`, texto: texto.trim(), fixado_ate, criado_por: user?.id ?? null, criado_em: new Date().toISOString() });
    return;
  }
  const { error } = await supabase.from("avisos").insert({ texto: texto.trim(), fixado_ate, criado_por: user?.id });
  if (error) throw error;
}

export async function apagarAviso(id) {
  if (demo) {
    demo.avisos = demo.avisos.filter(a => a.id !== id);
    return;
  }
  const { error } = await supabase.from("avisos").delete().eq("id", id);
  if (error) throw error;
}

// O que cada pessoa já viu fica neste navegador: avisos novos de outras pessoas aparecem no sino.
const chaveVisto = user => `aef_avisos_vistos_${user?.id ?? "x"}`;
export const avisosVistosEm = user => {
  try { return localStorage.getItem(chaveVisto(user)) || ""; } catch { return ""; }
};
export const marcarAvisosVistos = user => {
  try { localStorage.setItem(chaveVisto(user), new Date().toISOString()); } catch { /* sem localStorage, o aviso só continua no sino */ }
};

export function avisoErrorMessage(error) {
  const msg = error?.message || "";
  if (/relation .*avisos|does not exist|schema cache/i.test(msg)) return "Os avisos ainda não foram ativados no banco (falta rodar o SQL 023).";
  return msg || "Não deu certo. Tente de novo.";
}
