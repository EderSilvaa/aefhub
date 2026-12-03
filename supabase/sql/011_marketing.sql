-- AEF Hub: Marketing no banco: os pedidos dos setores (demandas) e o calendário editorial (postagens).
-- Depende de 002_voluntarios.sql (tem_modulo) e 004_operacoes.sql (membro_atual_id).
-- Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo sem problema.

-- 1. Demandas: qualquer membro pede, todos veem no Mural, o Marketing toca.
create table if not exists public.marketing_demandas (
  id bigint generated always as identity primary key,
  titulo text not null check (length(trim(titulo)) > 0),
  setor text,
  formato text,
  prioridade text not null default 'media' check (prioridade in ('baixa', 'media', 'alta')),
  prazo date,
  descricao text,
  status text not null default 'brief_recebido' check (status in ('brief_recebido', 'em_producao', 'em_aprovacao', 'entregue')),
  solicitante_id bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.marketing_demandas enable row level security;

drop policy if exists "membros veem demandas" on public.marketing_demandas;
create policy "membros veem demandas" on public.marketing_demandas
  for select to authenticated
  using (public.membro_atual_id() is not null);

drop policy if exists "membros pedem ao Marketing" on public.marketing_demandas;
create policy "membros pedem ao Marketing" on public.marketing_demandas
  for insert to authenticated
  with check (public.membro_atual_id() is not null and solicitante_id = public.membro_atual_id() and status = 'brief_recebido');

drop policy if exists "Marketing atualiza demandas" on public.marketing_demandas;
create policy "Marketing atualiza demandas" on public.marketing_demandas
  for update to authenticated
  using (public.tem_modulo('marketing'))
  with check (public.tem_modulo('marketing'));

drop policy if exists "Marketing apaga demandas" on public.marketing_demandas;
create policy "Marketing apaga demandas" on public.marketing_demandas
  for delete to authenticated
  using (public.tem_modulo('marketing') or (solicitante_id = public.membro_atual_id() and status = 'brief_recebido'));

-- 2. Postagens: calendário editorial e rascunhos de conteúdo, só do Marketing.
create table if not exists public.marketing_posts (
  id bigint generated always as identity primary key,
  acao text not null check (length(trim(acao)) > 0),   -- tema ou ação do post
  legenda text,
  canal text not null default 'Instagram',
  status text not null default 'rascunho' check (status in ('rascunho', 'em_aprovacao', 'agendado', 'publicado')),
  data_agendada date,
  hora time,
  responsavel text,
  google_agenda boolean not null default false,
  criado_por bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  criado_em timestamptz not null default now()
);

alter table public.marketing_posts enable row level security;

drop policy if exists "Marketing cuida das postagens" on public.marketing_posts;
create policy "Marketing cuida das postagens" on public.marketing_posts
  for all to authenticated
  using (public.tem_modulo('marketing'))
  with check (public.tem_modulo('marketing'));
