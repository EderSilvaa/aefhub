import { C } from "@/lib/theme";
import { supabase } from "@/lib/supabase";
import { listEquipe } from "@/data/acoes";
import { ACCESS_PROFILES, DEMO_USERS } from "@/lib/access";

// ─── APP ──────────────────────────────────────────────────────────────────────
// ─── MARKETING ───────────────────────────────────────────────────────────────
export const ACERVO_MOCK = [
  { id: 1, nome: "Café de Rua — Abril 2025", tipo: "foto", acao: "Café de Rua", data: "26/04/2025", url: "https://picsum.photos/seed/cafe1/400/300", tags: ["ação", "voluntários"] },
  { id: 2, nome: "Ação de Saúde Guamá", tipo: "foto", acao: "Saúde", data: "19/04/2025", url: "https://picsum.photos/seed/saude1/400/300", tags: ["saúde", "comunidade"] },
  { id: 3, nome: "Visita Orfanato", tipo: "foto", acao: "Orfanato", data: "12/04/2025", url: "https://picsum.photos/seed/orfanato1/400/300", tags: ["crianças", "social"] },
  { id: 4, nome: "Sopão da Noite", tipo: "foto", acao: "Sopão", data: "05/04/2025", url: "https://picsum.photos/seed/sopao1/400/300", tags: ["alimentação"] },
  { id: 5, nome: "Logo AEF Principal", tipo: "logo", acao: "—", data: "—", url: "https://picsum.photos/seed/logo1/400/300", tags: ["identidade"] },
  { id: 6, nome: "Banner Aniversário 10 Anos", tipo: "arte", acao: "—", data: "—", url: "https://picsum.photos/seed/banner1/400/300", tags: ["aniversário"] },
];

export const POSTS_MOCK = [
  { id: 1, legenda: "Mais um Café de Rua realizado com amor. Nossa equipe esteve presente servindo centenas de pessoas em situação de vulnerabilidade nas ruas de Belém.", acao: "Café de Rua", data: "26/04/2025", status: "rascunho", canal: "Instagram", responsavel: "Duda Martins" },
  { id: 2, legenda: "Ação de Saúde no Guamá: levamos atendimento médico gratuito para a comunidade. Porque saúde é direito de todos.", acao: "Saúde", data: "19/04/2025", status: "publicado", canal: "Instagram", responsavel: "Duda Martins" },
  { id: 3, legenda: "Abrimos maio com uma convocação especial para o Sopão da Noite. Precisamos de voluntários, parceiros e divulgação local.", acao: "Sopão da Noite", data: "25/08/2026", status: "agendado", canal: "WhatsApp", responsavel: "Flávia Moraes", scheduledDate: "2026-08-25", scheduledTime: "09:00" },
  { id: 4, legenda: "Bastidores da preparação do Inverno Solidário e chamada para novas doações.", acao: "Inverno Solidário", data: "27/08/2026", status: "agendado", canal: "Instagram", responsavel: "Duda Martins", scheduledDate: "2026-08-27", scheduledTime: "18:30" },
  { id: 5, legenda: "Transparência também é cuidado: confira os principais números do semestre.", acao: "Prestação de Contas", data: "29/08/2026", status: "agendado", canal: "LinkedIn", responsavel: "Camila Rocha", scheduledDate: "2026-08-29", scheduledTime: "10:00" },
];

export const MARKETING_CAMPAIGNS_SEED = [
  { id: 1, nome: "Inverno Solidário", objetivo: "Arrecadar agasalhos e ampliar captação recorrente", canal: "Multi-canal", inicio: "2026-08-18", fim: "2026-09-12", status: "ativa", responsavel: "Duda Martins", meta: "120 doações", progresso: 68, deliverables: 7 },
  { id: 2, nome: "Voluntariado Setembro", objetivo: "Atrair novos voluntários para operações de rua", canal: "Instagram", inicio: "2026-09-01", fim: "2026-09-20", status: "planejada", responsavel: "Eder Silva", meta: "35 inscrições", progresso: 18, deliverables: 5 },
  { id: 3, nome: "Prestação de Contas Semestral", objetivo: "Publicar transparência e reforçar credibilidade institucional", canal: "Site + E-mail", inicio: "2026-08-05", fim: "2026-08-25", status: "em_revisao", responsavel: "Camila Rocha", meta: "1 relatório público", progresso: 82, deliverables: 3 },
];

export const MARKETING_REQUESTS_SEED = [
  { id: 1, titulo: "Cobertura da ação no Guamá", solicitante: "Flávia Souza", setor: "Operações", formato: "Story + carrossel", prioridade: "alta", prazo: "2026-08-27", status: "brief_recebido", descricao: "Precisamos de story + carrossel com foco em impacto e chamada para próximas ações.", tempoSolicitacao: "há 20 min" },
  { id: 2, titulo: "Campanha de voluntariado feminino", solicitante: "Ingrid Lima", setor: "RH", formato: "Campanha", prioridade: "media", prazo: "2026-09-02", status: "em_producao", descricao: "Peças para Instagram e WhatsApp com foco em acolhimento e capacitação.", tempoSolicitacao: "há 2h", tempoAtualizacao: "há 35 min" },
  { id: 3, titulo: "Post de transparência financeira", solicitante: "Camila Rocha", setor: "Financeiro", formato: "Post estático", prioridade: "alta", prazo: "2026-08-29", status: "em_aprovacao", descricao: "Resumo visual do mês com números principais e destino dos recursos.", tempoSolicitacao: "ontem", tempoAtualizacao: "há 1h" },
];

export const MARKETING_STORAGE_KEYS = {
  acervo: "aef_marketing_acervo",
  posts: "aef_marketing_posts",
  campaigns: "aef_marketing_campaigns",
  requests: "aef_marketing_requests",
};

export const MARKETING_CAMPAIGN_STATUS = {
  planejada: { label: "Planejada", color: "#1D4ED8", bg: "rgba(29,78,216,0.10)" },
  ativa: { label: "Ativa", color: "#15803D", bg: "rgba(34,197,94,0.10)" },
  em_revisao: { label: "Em revisão", color: "#B45309", bg: "rgba(245,158,11,0.12)" },
  concluida: { label: "Concluída", color: C.textSecondary, bg: C.borderLight },
};

export const MARKETING_REQUEST_STATUS = {
  brief_recebido: { label: "Brief recebido", color: "#7C3AED", bg: "rgba(124,58,237,0.10)" },
  em_producao: { label: "Em produção", color: "#0D9488", bg: "rgba(13,148,136,0.10)" },
  em_aprovacao: { label: "Em aprovação", color: "#B45309", bg: "rgba(245,158,11,0.12)" },
  entregue: { label: "Entregue", color: "#15803D", bg: "rgba(34,197,94,0.10)" },
};

export const MARKETING_POST_STATUS = {
  rascunho: { label: "Rascunho", color: "#B45309", bg: "rgba(245,158,11,0.12)" },
  em_aprovacao: { label: "Em aprovação", color: "#7C3AED", bg: "rgba(124,58,237,0.10)" },
  agendado: { label: "Agendado", color: "#1D4ED8", bg: "rgba(29,78,216,0.10)" },
  publicado: { label: "Publicado", color: "#15803D", bg: "rgba(34,197,94,0.10)" },
};

export function readMarketingStore(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch {
    return fallback;
  }
}

export const marketingDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const marketingDateLabel = (dateKey) => {
  if (!dateKey) return "";
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString("pt-BR");
};

export const googleCalendarUrl = (post) => {
  const start = new Date(`${post.scheduledDate}T${post.scheduledTime || "09:00"}:00`);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const stamp = (date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Postagem: ${post.acao}`,
    dates: `${stamp(start)}/${stamp(end)}`,
    details: `${post.legenda || "Conteúdo programado pela equipe de Marketing"}\n\nCanal: ${post.canal}\nResponsável: ${post.responsavel}`,
    ctz: "America/Sao_Paulo",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

// ─── Database (Supabase) with the demo fallback ──────────────────────────────
// Demandas (requests from every sector) and postagens (editorial calendar and drafts).
// Without Supabase they stay in this browser's localStorage, starting from the samples above.

const writeMarketingStore = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full storage */ } };

// "agora", "há 20 min", "há 2h", "ontem", "há 3 dias"
export function tempoRelativo(iso) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h}h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

let nomesCache = null;
async function nomesDaEquipe() {
  if (!nomesCache) {
    try { nomesCache = new Map((await listEquipe()).map(m => [m.id, m.nome])); } catch { nomesCache = new Map(); }
  }
  return nomesCache;
}

const demandaFromRow = (row, nomes) => ({
  id: row.id,
  titulo: row.titulo,
  solicitante: nomes.get(row.solicitante_id) || row.setor || "Membro",
  solicitanteId: row.solicitante_id,
  setor: row.setor || "",
  formato: row.formato || "",
  prioridade: row.prioridade,
  prazo: row.prazo || "",
  descricao: row.descricao || "",
  status: row.status,
  createdAt: row.criado_em,
  updatedAt: row.atualizado_em,
  tempoSolicitacao: tempoRelativo(row.criado_em),
  tempoAtualizacao: row.atualizado_em && row.atualizado_em !== row.criado_em ? tempoRelativo(row.atualizado_em) : "",
});

export async function listDemandas() {
  if (!supabase) return readMarketingStore(MARKETING_STORAGE_KEYS.requests, MARKETING_REQUESTS_SEED);
  const [{ data, error }, nomes] = await Promise.all([
    supabase.from("marketing_demandas").select("*").order("criado_em", { ascending: false }),
    nomesDaEquipe(),
  ]);
  if (error) throw error;
  return data.map(row => demandaFromRow(row, nomes));
}

export async function criarDemanda(form, user) {
  const campos = {
    titulo: form.titulo.trim(), setor: form.setor || null, formato: form.formato || null, prioridade: form.prioridade || "media",
    prazo: form.prazo || null, descricao: form.descricao?.trim() || null,
  };
  if (!supabase) {
    const agora = new Date().toISOString();
    const nova = { id: Date.now(), ...campos, solicitante: user?.name || "Diretoria", status: "brief_recebido", createdAt: agora, updatedAt: agora, tempoSolicitacao: "agora" };
    writeMarketingStore(MARKETING_STORAGE_KEYS.requests, [nova, ...readMarketingStore(MARKETING_STORAGE_KEYS.requests, MARKETING_REQUESTS_SEED)]);
    return nova;
  }
  const { data, error } = await supabase.from("marketing_demandas").insert(campos).select().single();
  if (error) throw error;
  return demandaFromRow(data, await nomesDaEquipe());
}

export async function atualizarStatusDemanda(id, status) {
  if (!supabase) {
    const lista = readMarketingStore(MARKETING_STORAGE_KEYS.requests, MARKETING_REQUESTS_SEED)
      .map(r => (r.id === id ? { ...r, status, updatedAt: new Date().toISOString(), tempoAtualizacao: "agora" } : r));
    writeMarketingStore(MARKETING_STORAGE_KEYS.requests, lista);
    return lista.find(r => r.id === id);
  }
  const { data, error } = await supabase.from("marketing_demandas").update({ status, atualizado_em: new Date().toISOString() }).eq("id", id).select().single();
  if (error) throw error;
  return demandaFromRow(data, await nomesDaEquipe());
}

const postFromRow = row => ({
  id: row.id,
  acao: row.acao,
  legenda: row.legenda || "",
  canal: row.canal,
  status: row.status,
  responsavel: row.responsavel || "",
  responsavelId: row.responsavel_id ?? null,
  criadoPor: row.criado_por ?? null,
  criadoEm: row.criado_em,
  scheduledDate: row.data_agendada || "",
  scheduledTime: row.hora ? row.hora.slice(0, 5) : "",
  data: row.data_agendada ? marketingDateLabel(row.data_agendada) : new Date(row.criado_em).toLocaleDateString("pt-BR"),
  googleCalendarSent: !!row.google_agenda,
});

export async function listPosts() {
  if (!supabase) return readMarketingStore(MARKETING_STORAGE_KEYS.posts, POSTS_MOCK);
  const { data, error } = await supabase.from("marketing_posts").select("*").order("criado_em", { ascending: false });
  if (error) throw error;
  return data.map(postFromRow);
}

// The Marketing team, to choose who takes a post: members with the Marketing module.
export async function timeMarketing() {
  if (!supabase) {
    return DEMO_USERS.filter(u => (ACCESS_PROFILES[u.profileId]?.modules || []).includes("marketing")).map(u => ({ id: u.id, nome: u.name }));
  }
  const { data, error } = await supabase.rpc("time_marketing");
  if (error) return []; // SQL 031 not run yet: the field stays free text
  return data;
}

// post: { acao, legenda, canal, status, responsavel, responsavelId, scheduledDate, scheduledTime, criadoPor }
export async function criarPost(post) {
  if (!supabase) {
    const novo = { id: Date.now(), criadoEm: new Date().toISOString(), ...post, data: post.scheduledDate ? marketingDateLabel(post.scheduledDate) : new Date().toLocaleDateString("pt-BR"), googleCalendarSent: false };
    writeMarketingStore(MARKETING_STORAGE_KEYS.posts, [novo, ...readMarketingStore(MARKETING_STORAGE_KEYS.posts, POSTS_MOCK)]);
    return novo;
  }
  const { data, error } = await supabase.from("marketing_posts").insert({
    acao: post.acao.trim(), legenda: post.legenda?.trim() || null, canal: post.canal || "Instagram", status: post.status || "rascunho",
    responsavel: post.responsavel || null, data_agendada: post.scheduledDate || null, hora: post.scheduledTime || null,
    ...(post.responsavelId ? { responsavel_id: post.responsavelId } : {}),
  }).select().single();
  if (error) throw error;
  return postFromRow(data);
}

export async function marcarGoogleAgenda(id) {
  if (!supabase) {
    const lista = readMarketingStore(MARKETING_STORAGE_KEYS.posts, POSTS_MOCK).map(p => (p.id === id ? { ...p, googleCalendarSent: true } : p));
    writeMarketingStore(MARKETING_STORAGE_KEYS.posts, lista);
    return lista.find(p => p.id === id);
  }
  const { data, error } = await supabase.from("marketing_posts").update({ google_agenda: true }).eq("id", id).select().single();
  if (error) throw error;
  return postFromRow(data);
}

export async function excluirPost(id) {
  if (!supabase) {
    writeMarketingStore(MARKETING_STORAGE_KEYS.posts, readMarketingStore(MARKETING_STORAGE_KEYS.posts, POSTS_MOCK).filter(p => p.id !== id));
    return;
  }
  const { error } = await supabase.from("marketing_posts").delete().eq("id", id);
  if (error) throw error;
}

export function marketingErrorMessage(error) {
  if (error) console.error("[marketing]", error);
  if (["42P01", "PGRST205", "42703", "PGRST204"].includes(error?.code)) return "O banco está desatualizado: falta rodar o arquivo 011_marketing.sql no Supabase.";
  if (error?.code === "42501" || /row-level security/i.test(error?.message || "")) return "Seu perfil não pode fazer isso no Marketing.";
  return "Não foi possível salvar. Tente de novo.";
}
