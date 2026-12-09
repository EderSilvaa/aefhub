import { supabase } from "@/lib/supabase";
import { DEMO_USERS } from "@/lib/access";

// Votações: qualquer membro abre; quem abre escolhe quem vota (todos ou só a Diretoria),
// a regra (maioria dos votos ou maioria absoluta) e o prazo. Mesmas funções nos dois modos:
// Supabase quando configurado, e uma lista na memória no modo demonstração.

export const PUBLICO = { todos: "Todos os membros", diretoria: "Só a Diretoria" };
export const REGRA = {
  simples: { label: "Maioria dos votos", ajuda: "Aprova se tiver mais \"Aprovar\" do que \"Reprovar\". Abstenções e quem não votou não contam." },
  absoluta: { label: "Maioria absoluta", ajuda: "Só aprova com \"Aprovar\" de mais da metade de todos que podem votar. Quem não votou conta contra." },
};
export const VOTO_LABEL = { sim: "Aprovou", nao: "Reprovou", abster: "Absteve-se" };

const DIRETORIA = ["diretoria", "super_admin"];
const horas = h => new Date(Date.now() + h * 3600000).toISOString();

const demo = supabase ? null : {
  votacoes: [{
    id: "demo-v1",
    titulo: "Aprovação do orçamento da Ceia de Natal",
    descricao: "Proposta de R$ 4.800 para a Ceia de Natal 2026: R$ 3.100 em alimentação, R$ 900 em estrutura, R$ 500 em transporte e R$ 300 de reserva.",
    publico: "diretoria",
    regra: "absoluta",
    eleitores: DEMO_USERS.filter(u => DIRETORIA.includes(u.profileId)).map(u => u.id),
    encerra_em: horas(30),
    criada_por: 7,
    criada_em: horas(-3),
    encerrada_em: null,
    ata_arquivada: false,
  }],
  votos: [{ votacao_id: "demo-v1", membro_id: 7, voto: "sim", votado_em: horas(-2) }],
};

const fromRow = (row, votos) => ({
  id: row.id,
  titulo: row.titulo,
  descricao: row.descricao || "",
  publico: row.publico,
  regra: row.regra,
  eleitores: (row.eleitores || []).map(Number),
  encerraEm: row.encerra_em,
  criadaPor: row.criada_por == null ? null : Number(row.criada_por),
  criadaEm: row.criada_em,
  encerradaEm: row.encerrada_em,
  ataArquivada: !!row.ata_arquivada,
  votos: votos.filter(v => v.votacao_id === row.id).map(v => ({ membroId: Number(v.membro_id), voto: v.voto, em: v.votado_em })),
});

export async function listVotacoes() {
  if (demo) return demo.votacoes.map(v => fromRow(v, demo.votos)).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
  const [{ data: rows, error }, { data: votos, error: erroVotos }] = await Promise.all([
    supabase.from("votacoes").select("*").order("criada_em", { ascending: false }).limit(60),
    supabase.from("votos").select("votacao_id, membro_id, voto, votado_em"),
  ]);
  if (error) throw error;
  if (erroVotos) throw erroVotos;
  return rows.map(r => fromRow(r, votos));
}

export async function abrirVotacao({ titulo, descricao, publico, regra, dias }, user) {
  if (demo) {
    const row = {
      id: `demo-v${Date.now()}`, titulo: titulo.trim(), descricao: descricao.trim() || null, publico, regra,
      eleitores: DEMO_USERS.filter(u => publico === "todos" || DIRETORIA.includes(u.profileId)).map(u => u.id),
      encerra_em: horas(dias * 24), criada_por: user?.id ?? null, criada_em: new Date().toISOString(), encerrada_em: null, ata_arquivada: false,
    };
    demo.votacoes.push(row);
    return fromRow(row, demo.votos);
  }
  const { error } = await supabase.rpc("abrir_votacao", { p_titulo: titulo, p_descricao: descricao, p_publico: publico, p_regra: regra, p_dias: dias });
  if (error) throw error;
}

export async function votar(votacaoId, voto, user) {
  if (demo) {
    const existente = demo.votos.find(v => v.votacao_id === votacaoId && v.membro_id === user?.id);
    if (existente) Object.assign(existente, { voto, votado_em: new Date().toISOString() });
    else demo.votos.push({ votacao_id: votacaoId, membro_id: user?.id, voto, votado_em: new Date().toISOString() });
    return;
  }
  const { error } = await supabase.rpc("votar", { p_votacao: votacaoId, p_voto: voto });
  if (error) throw error;
}

export async function encerrarVotacao(votacaoId) {
  if (demo) {
    const v = demo.votacoes.find(x => x.id === votacaoId);
    if (v) v.encerrada_em = new Date().toISOString();
    return;
  }
  const { error } = await supabase.rpc("encerrar_votacao", { p_votacao: votacaoId });
  if (error) throw error;
}

export async function marcarAtaArquivada(votacaoId) {
  if (demo) {
    const v = demo.votacoes.find(x => x.id === votacaoId);
    if (v) v.ata_arquivada = true;
    return;
  }
  const { error } = await supabase.rpc("marcar_ata_votacao", { p_votacao: votacaoId });
  if (error) throw error;
}

// Situação e resultado de uma votação.
export function apurar(v) {
  const conta = t => v.votos.filter(x => x.voto === t && v.eleitores.includes(x.membroId)).length;
  const sim = conta("sim"), nao = conta("nao"), abster = conta("abster");
  const total = v.eleitores.length;
  const encerrada = !!v.encerradaEm || new Date(v.encerraEm).getTime() <= Date.now();
  const aprovada = v.regra === "absoluta" ? sim > total / 2 : sim > nao;
  return { sim, nao, abster, total, votaram: sim + nao + abster, encerrada, aprovada };
}

export const meuVoto = (v, user) => v.votos.find(x => x.membroId === Number(user?.id))?.voto || null;
export const possoVotar = (v, user) => v.eleitores.includes(Number(user?.id));

export function votacaoErrorMessage(error) {
  const msg = error?.message || "";
  if (/relation .*votacoes|does not exist|schema cache/i.test(msg)) return "As votações ainda não foram ativadas no banco (falta rodar o SQL 021).";
  return msg || "Não deu certo. Tente de novo.";
}
