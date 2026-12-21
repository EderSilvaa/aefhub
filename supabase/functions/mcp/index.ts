// AEF Hub: função "mcp". É o conector do Claude: deixa cada membro perguntar ao Claude sobre o Hub
// ("quantos inscritos tem a ação de sábado?", "tem votação aberta?") sem abrir o app.
//
// Como é seguro:
// - Só consulta. Nenhuma ferramenta daqui grava, muda ou apaga nada no banco.
// - Cada pessoa entra com o próprio login do Google (pelo servidor OAuth do Supabase, com a tela
//   de autorização em hub.amoremfoco.org/oauth/consent). As consultas rodam com o login dela, então
//   valem as mesmas regras de acesso do Hub: ela só vê o que já vê no app. Não há chave de administrador aqui.
// - Não devolve dados pessoais de voluntários (nome, telefone, documento, saúde): só números e resumos.
//   Nomes que aparecem são da equipe (membros), como no próprio Hub.
//
// Publicar com "Verify JWT" desligado (o Claude precisa receber o aviso de "faça login" antes de ter um token):
//   npx supabase functions deploy mcp --no-verify-jwt
// O login é conferido aqui dentro, em toda chamada.
// SUPABASE_URL e SUPABASE_ANON_KEY o Supabase já fornece sozinho.

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const MCP_URL = `${SUPABASE_URL}/functions/v1/mcp`;
const METADATA_URL = `${MCP_URL}/.well-known/oauth-protected-resource`;
const VERSOES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version, mcp-session-id",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "WWW-Authenticate",
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });

// ─── Datas (Belém, UTC-3, sem horário de verão) ──────────────────────────────
const hoje = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const br = (iso?: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : null);
const brHora = (iso?: string | null) =>
  iso ? new Date(new Date(iso).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 16).replace(/^(\d+)-(\d+)-(\d+)T/, "$3/$2/$1 ") : null;
const statusDaAcao = (status: string, data: string) =>
  status === "concluída" || status === "cancelada" ? status : data <= hoje() ? "em andamento" : "planejamento";

// ─── As ferramentas (todas só leitura) ───────────────────────────────────────
const FERRAMENTAS = [
  {
    name: "quem_sou_eu",
    title: "Quem está conectado",
    description: "Mostra com qual membro do AEF Hub o Claude está conectado (nome, perfil e área). Use para conferir o acesso.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "listar_acoes",
    title: "Listar ações",
    description:
      "Lista as ações do Amor em Foco: nome, tipo, data, local, situação, se as inscrições estão abertas, quantos se inscreveram e quantos estão na equipe. Não traz nomes de voluntários.",
    inputSchema: {
      type: "object",
      properties: {
        quando: { type: "string", enum: ["proximas", "passadas", "todas"], description: "proximas (de hoje em diante, padrão), passadas ou todas" },
        limite: { type: "integer", minimum: 1, maximum: 50, description: "quantas ações no máximo (padrão 10)" },
      },
    },
  },
  {
    name: "ver_acao",
    title: "Ver uma ação",
    description:
      "Detalhes de uma ação, procurando pelo nome (ou parte dele): situação, coordenação, inscritos, equipe, presença no dia e na capacitação, e o relatório final se já foi finalizada. Só números, sem nomes de voluntários.",
    inputSchema: {
      type: "object",
      properties: { busca: { type: "string", minLength: 2, description: "nome da ação ou parte dele" } },
      required: ["busca"],
    },
  },
  {
    name: "votacoes",
    title: "Votações",
    description: "Votações do Hub: título, prazo, quantos já votaram, se a pessoa conectada já votou e, nas encerradas, o resultado (sim, não, abstenção).",
    inputSchema: {
      type: "object",
      properties: { incluir_encerradas: { type: "boolean", description: "também mostrar as encerradas (padrão: só as abertas)" } },
    },
  },
  {
    name: "avisos_do_mural",
    title: "Avisos do mural",
    description: "Os avisos mais recentes do mural do Hub, com quem escreveu e quais estão fixados.",
    inputSchema: {
      type: "object",
      properties: { limite: { type: "integer", minimum: 1, maximum: 30, description: "quantos avisos (padrão 10)" } },
    },
  },
  {
    name: "frequencia",
    title: "Frequência nas ações",
    description:
      "Presenças, faltas e justificativas de voluntários e da equipe nas ações de um período, ação por ação e no total. Só números. Quem não é de RH ou Operações vê apenas a própria participação.",
    inputSchema: {
      type: "object",
      properties: {
        desde: { type: "string", description: "data inicial AAAA-MM-DD (padrão: 90 dias atrás)" },
        ate: { type: "string", description: "data final AAAA-MM-DD (padrão: hoje)" },
      },
    },
  },
  {
    name: "resumo_do_ano",
    title: "Resumo do ano",
    description: "Números de um ano: ações feitas, canceladas e planejadas, público atendido, inscrições e participações de voluntários.",
    inputSchema: {
      type: "object",
      properties: { ano: { type: "integer", minimum: 2015, maximum: 2100, description: "o ano (padrão: o atual)" } },
    },
  },
];

const INSTRUCOES =
  "Conector do AEF Hub, o sistema interno do Amor em Foco (associação filantrópica de Belém, PA). " +
  "Só consulta: não grava nada. Responda em português simples. As respostas seguem as permissões de quem está conectado. " +
  "Não há dados pessoais de voluntários aqui; se pedirem, explique que isso se vê no próprio Hub (hub.amoremfoco.org).";

type Args = Record<string, unknown>;
type Ctx = { db: SupabaseClient; email: string };

async function nomesDaEquipe(db: SupabaseClient) {
  const { data } = await db.from("equipe").select("id, nome");
  return new Map<number, string>((data || []).map((m: { id: number; nome: string }) => [m.id, m.nome]));
}

async function contarInscritos(db: SupabaseClient, ids: string[]) {
  if (!ids.length) return null;
  const { data, error } = await db.from("inscricoes").select("acao_id").in("acao_id", ids);
  if (error) return null; // quem não vê inscrições recebe a ação sem esse número
  const conta: Record<string, number> = {};
  (data || []).forEach((r: { acao_id: string }) => (conta[r.acao_id] = (conta[r.acao_id] || 0) + 1));
  return conta;
}

type Part = { papel: string; presenca: string | null; presenca_capacitacao?: string | null; coordena?: boolean; membro_id: number | null };
const contaPresenca = (ps: Part[], campo: "presenca" | "presenca_capacitacao" = "presenca") => ({
  presentes: ps.filter((p) => p[campo] === "presente").length,
  faltas: ps.filter((p) => p[campo] === "falta").length,
  justificadas: ps.filter((p) => p[campo] === "justificada").length,
  sem_marcacao: ps.filter((p) => !p[campo]).length,
});

const ACAO_CAMPOS = "id, nome, tipo, data, local, status, inscricoes_abertas, publico_atendido, participacoes(papel, presenca, coordena, membro_id)";

async function executar(nome: string, args: Args, { db, email }: Ctx): Promise<unknown> {
  switch (nome) {
    case "quem_sou_eu": {
      const { data } = await db.from("membros").select("nome, perfil, cargo, area, ativo").eq("email", email).maybeSingle();
      if (!data || !data.ativo) return { aviso: `O e-mail ${email} não é de um membro ativo do Hub. Peça acesso a quem cuida de RH → Acessos.` };
      return { nome: data.nome, perfil: data.perfil, cargo: data.cargo || null, area: data.area || null };
    }

    case "listar_acoes": {
      const quando = (args.quando as string) || "proximas";
      const limite = Math.min(Math.max(Number(args.limite) || 10, 1), 50);
      let q = db.from("acoes").select(ACAO_CAMPOS);
      if (quando === "proximas") q = q.gte("data", hoje()).order("data", { ascending: true });
      else if (quando === "passadas") q = q.lt("data", hoje()).order("data", { ascending: false });
      else q = q.order("data", { ascending: false });
      const { data, error } = await q.limit(limite);
      if (error) throw error;
      const inscritos = await contarInscritos(db, (data || []).map((a) => a.id));
      return {
        hoje: br(hoje()),
        acoes: (data || []).map((a) => {
          const ps = (a.participacoes || []) as Part[];
          return {
            nome: a.nome,
            tipo: a.tipo,
            data: br(a.data),
            local: a.local || null,
            situacao: statusDaAcao(a.status, a.data),
            inscricoes_abertas: !!a.inscricoes_abertas,
            inscritos: inscritos ? inscritos[a.id] || 0 : "sem acesso",
            voluntarios_na_equipe: ps.filter((p) => p.papel === "voluntario").length,
            organizadores: ps.filter((p) => p.papel === "organizador").length,
            publico_atendido: a.publico_atendido ?? null,
          };
        }),
      };
    }

    case "ver_acao": {
      const busca = String(args.busca || "").trim().replace(/[%_,()]/g, " ");
      if (busca.length < 2) return { aviso: "Diga o nome da ação (ou parte dele)." };
      const { data, error } = await db.from("acoes")
        .select("id, nome, tipo, data, local, status, inscricoes_abertas, inscricoes_fechadas_em, plano_status, publico_atendido, servido, resumo, finalizada_em, finalizada_por, cancelada_motivo, responsavel_id").ilike("nome", `%${busca}%`).order("data", { ascending: false }).limit(5);
      if (error) throw error;
      if (!data?.length) return { aviso: `Nenhuma ação com "${busca}" no nome.` };
      const a = data[0];
      const { data: ps } = await db.from("participacoes").select("papel, presenca, presenca_capacitacao, coordena, membro_id").eq("acao_id", a.id);
      const parts = (ps || []) as Part[];
      const vols = parts.filter((p) => p.papel === "voluntario");
      const orgs = parts.filter((p) => p.papel === "organizador");
      const nomes = await nomesDaEquipe(db);
      const coord = orgs.filter((p) => p.coordena).map((p) => nomes.get(p.membro_id!)).filter(Boolean);
      const inscritos = await contarInscritos(db, [a.id]);
      return {
        nome: a.nome,
        tipo: a.tipo,
        data: br(a.data),
        local: a.local || null,
        situacao: statusDaAcao(a.status, a.data),
        coordenacao: coord.length ? coord : [nomes.get(a.responsavel_id)].filter(Boolean),
        plano_de_acao: a.plano_status || null,
        inscricoes_abertas: !!a.inscricoes_abertas,
        inscricoes_fechadas_em: brHora(a.inscricoes_fechadas_em),
        inscritos: inscritos ? inscritos[a.id] || 0 : "sem acesso",
        equipe: { voluntarios: vols.length, organizadores: orgs.length },
        presenca_no_dia_voluntarios: contaPresenca(vols),
        presenca_no_dia_organizadores: contaPresenca(orgs),
        presenca_na_capacitacao: contaPresenca(parts, "presenca_capacitacao"),
        relatorio_final: a.finalizada_em
          ? { finalizada_em: br(a.finalizada_em), por: nomes.get(a.finalizada_por) || null, publico_atendido: a.publico_atendido, servido: a.servido || [], resumo: a.resumo || "" }
          : null,
        cancelada: a.status === "cancelada" ? { motivo: a.cancelada_motivo || "" } : null,
        outras_acoes_com_esse_nome: data.slice(1).map((o) => `${o.nome} (${br(o.data)})`),
      };
    }

    case "votacoes": {
      const todas = !!args.incluir_encerradas;
      const [{ data: vs, error }, { data: votos }, eu] = await Promise.all([
        db.from("votacoes").select("id, titulo, descricao, publico, regra, eleitores, encerra_em, encerrada_em, criada_em, criada_por").order("criada_em", { ascending: false }).limit(30),
        db.from("votos").select("votacao_id, membro_id, voto"),
        db.rpc("membro_atual_id"),
      ]);
      if (error) throw error;
      const nomes = await nomesDaEquipe(db);
      const agora = Date.now();
      const lista = (vs || [])
        .map((v) => {
          const aberta = !v.encerrada_em && new Date(v.encerra_em).getTime() > agora;
          const meus = (votos || []).filter((x: { votacao_id: string }) => x.votacao_id === v.id);
          const conta = (t: string) => meus.filter((x: { voto: string }) => x.voto === t).length;
          return {
            titulo: v.titulo,
            descricao: v.descricao || null,
            aberta,
            quem_vota: v.publico === "diretoria" ? "Diretoria" : "todos os membros",
            regra: v.regra === "absoluta" ? "maioria absoluta" : "maioria dos votos",
            aberta_por: nomes.get(v.criada_por) || null,
            prazo: brHora(v.encerrada_em || v.encerra_em),
            votaram: `${meus.length} de ${(v.eleitores || []).length}`,
            voce_vota: eu.data != null && (v.eleitores || []).includes(eu.data),
            voce_ja_votou: meus.some((x: { membro_id: number }) => x.membro_id === eu.data),
            resultado: aberta ? null : { sim: conta("sim"), nao: conta("nao"), abstencoes: conta("abster") },
          };
        })
        .filter((v) => todas || v.aberta);
      return lista.length ? { votacoes: lista } : { aviso: todas ? "Nenhuma votação no Hub." : "Nenhuma votação aberta agora." };
    }

    case "avisos_do_mural": {
      const limite = Math.min(Math.max(Number(args.limite) || 10, 1), 30);
      const { data, error } = await db.from("avisos").select("texto, fixado_ate, criado_por, criado_em").order("criado_em", { ascending: false }).limit(limite);
      if (error) throw error;
      const nomes = await nomesDaEquipe(db);
      const agora = Date.now();
      return {
        avisos: (data || []).map((a) => ({
          texto: a.texto,
          por: nomes.get(a.criado_por) || null,
          em: brHora(a.criado_em),
          fixado: !!a.fixado_ate && new Date(a.fixado_ate).getTime() > agora,
        })),
      };
    }

    case "frequencia": {
      const valida = (s: unknown) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
      const ate = valida(args.ate) || hoje();
      const desde = valida(args.desde) || new Date(Date.now() - 90 * 86400 * 1000).toISOString().slice(0, 10);
      const { data, error } = await db.from("acoes").select("nome, data, status, participacoes(papel, presenca, membro_id)")
        .gte("data", desde).lte("data", ate).neq("status", "cancelada").order("data", { ascending: true });
      if (error) throw error;
      const acoes = (data || []).filter((a) => a.data <= hoje());
      const todos = acoes.flatMap((a) => (a.participacoes || []) as Part[]);
      return {
        periodo: `${br(desde)} a ${br(ate)}`,
        acoes_no_periodo: acoes.length,
        total_voluntarios: contaPresenca(todos.filter((p) => p.papel === "voluntario")),
        total_organizadores: contaPresenca(todos.filter((p) => p.papel === "organizador")),
        por_acao: acoes.map((a) => {
          const ps = (a.participacoes || []) as Part[];
          return {
            acao: `${a.nome} (${br(a.data)})`,
            voluntarios: contaPresenca(ps.filter((p) => p.papel === "voluntario")),
            organizadores: contaPresenca(ps.filter((p) => p.papel === "organizador")),
          };
        }),
        observacao: "Os números seguem o que a pessoa conectada pode ver no Hub.",
      };
    }

    case "resumo_do_ano": {
      const ano = Number(args.ano) || Number(hoje().slice(0, 4));
      const { data, error } = await db.from("acoes").select("id, data, status, publico_atendido, participacoes(papel, presenca)")
        .gte("data", `${ano}-01-01`).lte("data", `${ano}-12-31`);
      if (error) throw error;
      const acoes = data || [];
      const sit = (a: { status: string; data: string }) => statusDaAcao(a.status, a.data);
      const feitas = acoes.filter((a) => sit(a) === "concluída");
      const inscritos = await contarInscritos(db, acoes.map((a) => a.id));
      const vols = acoes.flatMap((a) => ((a.participacoes || []) as Part[]).filter((p) => p.papel === "voluntario"));
      return {
        ano,
        acoes_finalizadas: feitas.length,
        acoes_canceladas: acoes.filter((a) => sit(a) === "cancelada").length,
        acoes_em_andamento_ou_planejadas: acoes.filter((a) => ["em andamento", "planejamento"].includes(sit(a))).length,
        publico_atendido: feitas.reduce((s, a) => s + (a.publico_atendido || 0), 0),
        inscricoes_recebidas: inscritos ? Object.values(inscritos).reduce((s, n) => s + n, 0) : "sem acesso",
        voluntarios_escalados: vols.length,
        presencas_de_voluntarios: vols.filter((p) => p.presenca === "presente").length,
        observacao: "Os números seguem o que a pessoa conectada pode ver no Hub.",
      };
    }
  }
  throw new Error(`Ferramenta desconhecida: ${nome}`);
}

// ─── Protocolo MCP (JSON-RPC por HTTP, sem sessão) ───────────────────────────
type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
const resposta = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const erro = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function atender(msg: Rpc, ctx: Ctx) {
  switch (msg.method) {
    case "initialize": {
      const pedida = String(msg.params?.protocolVersion || "");
      return resposta(msg.id, {
        protocolVersion: VERSOES.includes(pedida) ? pedida : VERSOES[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "aef-hub", title: "AEF Hub", version: "1.0.0" },
        instructions: INSTRUCOES,
      });
    }
    case "ping":
      return resposta(msg.id, {});
    case "tools/list":
      return resposta(msg.id, { tools: FERRAMENTAS.map((f) => ({ ...f, annotations: { readOnlyHint: true, openWorldHint: false } })) });
    case "tools/call": {
      const nome = String(msg.params?.name || "");
      if (!FERRAMENTAS.some((f) => f.name === nome)) return erro(msg.id, -32602, `Ferramenta desconhecida: ${nome}`);
      try {
        const saida = await executar(nome, (msg.params?.arguments as Args) || {}, ctx);
        return resposta(msg.id, { content: [{ type: "text", text: JSON.stringify(saida, null, 1) }] });
      } catch (e) {
        console.error(nome, e);
        const texto = e instanceof Error ? e.message : String((e as { message?: string })?.message || e);
        return resposta(msg.id, { content: [{ type: "text", text: `Não consegui consultar o Hub: ${texto}` }], isError: true });
      }
    }
    default:
      return erro(msg.id, -32601, `Método não suportado: ${msg.method}`);
  }
}

const pedeLogin = () =>
  json({ error: "unauthorized", error_description: "Entre com sua conta do AEF Hub." }, 401, {
    "WWW-Authenticate": `Bearer resource_metadata="${METADATA_URL}"`,
  });

Deno.serve(async (req) => {
  const caminho = new URL(req.url).pathname;
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  // Onde o Claude descobre que o login é pelo Supabase do Hub.
  if (caminho.endsWith("/oauth-protected-resource")) {
    return json({
      resource: MCP_URL,
      authorization_servers: [`${SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ["header"],
      resource_name: "AEF Hub",
    });
  }

  // Toda chamada precisa do login da pessoa.
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return pedeLogin();
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u, error: eu } = await db.auth.getUser(token);
  if (eu || !u?.user?.email) return pedeLogin();
  const ctx = { db, email: u.user.email.toLowerCase() };

  if (req.method !== "POST") return json(erro(null, -32000, "Use POST."), 405, { Allow: "POST, OPTIONS" });
  let corpo: Rpc | Rpc[];
  try {
    corpo = await req.json();
  } catch {
    return json(erro(null, -32700, "JSON inválido."), 400);
  }
  const lista = Array.isArray(corpo) ? corpo : [corpo];
  const respostas = [];
  for (const msg of lista) {
    if (msg?.id === undefined || msg.id === null) continue; // notificações (ex.: notifications/initialized) não têm resposta
    respostas.push(await atender(msg, ctx));
  }
  if (!respostas.length) return new Response(null, { status: 202, headers: CORS });
  return json(Array.isArray(corpo) ? respostas : respostas[0]);
});
