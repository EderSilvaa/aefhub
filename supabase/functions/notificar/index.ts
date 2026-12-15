// AEF Hub: função "notificar". Manda as notificações para o celular de quem ligou no Hub.
// Quem chama é o próprio banco (SQL 033 e 038): aviso novo, votação aberta, ação nova, postagem com responsável e,
// todo dia às 8h, o lembrete das postagens de hoje e de amanhã. O Hub chama com "teste" quando
// alguém liga as notificações, para confirmar que chegou.
// Cada coisa é avisada uma vez só (tabela push_enviados), então chamar de novo não repete nada.
//
// Segredos que precisam estar no Supabase (Edge Functions > Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   o par de chaves das notificações (a pública também está no Hub)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase já fornece sozinho.
// Publicar com "Verify JWT" desligado: o banco chama sem login.

import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") || "";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") || "";
const RECENTE_MS = 15 * 60 * 1000; // only things created in the last 15 minutes are announced

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails("https://hub.amoremfoco.org", VAPID_PUBLIC, VAPID_PRIVATE);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Aviso = { titulo: string; corpo: string; url: string; tag: string };

const corta = (t: string, n = 140) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const primeiroNome = (n?: string | null) => (n || "").trim().split(/\s+/)[0] || "Alguém";
const diaBr = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");
// "today" in Belém (UTC-3, no daylight saving)
const hojeBelem = (somaDias = 0) => new Date(Date.now() - 3 * 3600 * 1000 + somaDias * 86400 * 1000).toISOString().slice(0, 10);
const recente = (iso?: string | null) => !!iso && Date.now() - new Date(iso).getTime() < RECENTE_MS;

// true the first time a key is seen; false if it was already sent
async function primeiraVez(chave: string) {
  const { error } = await db.from("push_enviados").insert({ chave });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw error;
}

async function nomeDe(id?: number | null) {
  if (!id) return "";
  const { data } = await db.from("membros").select("nome").eq("id", id).maybeSingle();
  return data?.nome || "";
}

async function enviar(membros: number[], aviso: Aviso) {
  const ids = [...new Set(membros.filter(Boolean))];
  if (!ids.length) return 0;
  const { data: subs, error } = await db.from("push_inscricoes").select("id, endpoint, p256dh, auth").in("membro_id", ids);
  if (error) throw error;
  const carga = JSON.stringify(aviso);
  let ok = 0;
  await Promise.all((subs || []).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 24 * 3600 });
      ok++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.from("push_inscricoes").delete().eq("id", s.id); // phone turned it off or uninstalled
      else console.error("[notificar] envio", status, (e as Error).message);
    }
  }));
  return ok;
}

async function membrosAtivos(exceto?: number | null) {
  const { data, error } = await db.from("membros").select("id").eq("ativo", true);
  if (error) throw error;
  return (data || []).map(m => m.id as number).filter(id => id !== exceto);
}

async function aviso(id: string) {
  const { data: a } = await db.from("avisos").select("id, texto, criado_por, criado_em").eq("id", id).maybeSingle();
  if (!a || !recente(a.criado_em) || !(await primeiraVez(`aviso:${a.id}`))) return 0;
  const autor = primeiroNome(await nomeDe(a.criado_por));
  return enviar(await membrosAtivos(a.criado_por), {
    titulo: `Aviso de ${autor}`, corpo: corta(a.texto), url: "/?abrir=sino", tag: `aviso-${a.id}`,
  });
}

// a new action: the whole team hears about it (except who created it)
async function acao(id: string) {
  const { data: a } = await db.from("acoes").select("id, nome, data, local, criado_por, criado_em").eq("id", id).maybeSingle();
  if (!a || !recente(a.criado_em) || !(await primeiraVez(`acao:${a.id}`))) return 0;
  const autor = primeiroNome(await nomeDe(a.criado_por));
  const onde = [a.data ? diaBr(a.data) : "", a.local || ""].filter(Boolean).join(" · ");
  return enviar(await membrosAtivos(a.criado_por), {
    titulo: `Nova ação: ${corta(a.nome, 60)}`, corpo: `${autor} criou a ação${onde ? ` · ${onde}` : ""}`,
    url: `/?abrir=acao&id=${a.id}`, tag: `acao-${a.id}`,
  });
}

async function votacao(id: string) {
  const { data: v } = await db.from("votacoes").select("id, titulo, eleitores, encerra_em, criada_por, criada_em").eq("id", id).maybeSingle();
  if (!v || !recente(v.criada_em) || !(await primeiraVez(`votacao:${v.id}`))) return 0;
  const ate = new Date(new Date(v.encerra_em).getTime() - 3 * 3600 * 1000);
  const quando = `${String(ate.getUTCDate()).padStart(2, "0")}/${String(ate.getUTCMonth() + 1).padStart(2, "0")} às ${String(ate.getUTCHours()).padStart(2, "0")}:${String(ate.getUTCMinutes()).padStart(2, "0")}`;
  return enviar((v.eleitores as number[]).filter(e => e !== v.criada_por), {
    titulo: "Votação aberta", corpo: `${corta(v.titulo, 100)} · vote até ${quando}`, url: `/?abrir=votacao&id=${v.id}`, tag: `votacao-${v.id}`,
  });
}

async function postagem(id: number) {
  const { data: p } = await db.from("marketing_posts")
    .select("id, acao, canal, data_agendada, hora, status, responsavel_id, criado_por").eq("id", id).maybeSingle();
  if (!p?.responsavel_id || p.responsavel_id === p.criado_por || p.status === "publicado") return 0;
  if (!(await primeiraVez(`postagem:${p.id}:responsavel:${p.responsavel_id}`))) return 0;
  const autor = primeiroNome(await nomeDe(p.criado_por));
  const quando = p.data_agendada ? ` · ${diaBr(p.data_agendada)}${p.hora ? ` às ${String(p.hora).slice(0, 5)}` : ""}` : "";
  return enviar([p.responsavel_id], {
    titulo: "Você está numa postagem", corpo: `${autor} colocou você em "${corta(p.acao, 80)}" · ${p.canal}${quando}`,
    url: `/?abrir=postagem&dia=${p.data_agendada || ""}`, tag: `postagem-${p.id}`,
  });
}

async function lembretes() {
  const hoje = hojeBelem(), amanha = hojeBelem(1);
  const { data, error } = await db.from("marketing_posts")
    .select("id, acao, canal, data_agendada, hora, status, responsavel_id")
    .in("data_agendada", [hoje, amanha]).not("responsavel_id", "is", null).neq("status", "publicado");
  if (error) throw error;
  let ok = 0;
  for (const p of data || []) {
    const ehHoje = p.data_agendada === hoje;
    if (!(await primeiraVez(`postagem:${p.id}:lembrete:${p.data_agendada}:${ehHoje ? "hoje" : "amanha"}`))) continue;
    const hora = p.hora ? ` às ${String(p.hora).slice(0, 5)}` : "";
    ok += await enviar([p.responsavel_id], {
      titulo: ehHoje ? "Postagem é hoje" : "Postagem é amanhã",
      corpo: `${corta(p.acao, 90)} · ${p.canal}${hora}`, url: `/?abrir=postagem&dia=${p.data_agendada}`, tag: `postagem-${p.id}`,
    });
  }
  return ok;
}

// "teste": the member who just turned notifications on gets one, to see it works
async function teste(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const email = u?.user?.email?.toLowerCase();
  if (!email) return json({ erro: "Entre no Hub primeiro." }, 401);
  const { data: m } = await db.from("membros").select("id").eq("email", email).eq("ativo", true).maybeSingle();
  if (!m) return json({ erro: "Membro não encontrado." }, 403);
  const n = await enviar([m.id], {
    titulo: "Notificações ligadas", corpo: "Pronto! Avisos, votações, ações novas e suas postagens vão chegar aqui.", url: "/", tag: "teste",
  });
  return json({ enviados: n });
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json({ erro: "Faltam os segredos VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY no Supabase." }, 500);
  try {
    const corpo = await req.json().catch(() => ({}));
    switch (corpo?.tipo) {
      case "aviso": return json({ enviados: await aviso(String(corpo.id)) });
      case "votacao": return json({ enviados: await votacao(String(corpo.id)) });
      case "acao": return json({ enviados: await acao(String(corpo.id)) });
      case "postagem": return json({ enviados: await postagem(Number(corpo.id)) });
      case "lembretes": return json({ enviados: await lembretes() });
      case "teste": return await teste(req);
      default: return json({ erro: "Tipo desconhecido." }, 400);
    }
  } catch (e) {
    console.error("[notificar]", e);
    return json({ erro: "Não foi possível enviar." }, 500);
  }
});
