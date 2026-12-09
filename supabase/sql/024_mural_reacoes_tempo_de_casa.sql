-- AEF Hub: Mural com tempo de casa e reações (❤️).
-- 1) A lista da equipe passa a trazer desde quando cada pessoa está no Amor em Foco,
--    para o Mural lembrar o aniversário de casa. 2) Reações: cada membro curte uma atividade do Mural.
-- Depende de 005, 007, 016 e 022. Pode rodar de novo sem problema.

-- 1. Equipe com a data de entrada no Amor em Foco.
create or replace view public.equipe as
select id, nome, cargo, area, foto_url, no_amor_desde
from public.membros
where ativo and public.membro_atual_id() is not null;

revoke all on public.equipe from anon, public;
grant select on public.equipe to authenticated;

-- 2. Reações. "alvo" é o código da atividade no Mural (ex.: avi-<id>, acao-fim-<id>, doc-<id>).
create table if not exists public.reacoes (
  alvo text not null check (length(alvo) between 3 and 200),
  membro_id bigint not null references public.membros (id) on delete cascade default public.membro_atual_id(),
  criado_em timestamptz not null default now(),
  primary key (alvo, membro_id)
);

create index if not exists reacoes_criado_em on public.reacoes (criado_em desc);

alter table public.reacoes enable row level security;

drop policy if exists "membros veem reações" on public.reacoes;
create policy "membros veem reações" on public.reacoes
  for select to authenticated
  using (public.membro_atual_id() is not null);

drop policy if exists "membro reage" on public.reacoes;
create policy "membro reage" on public.reacoes
  for insert to authenticated
  with check (membro_id = public.membro_atual_id());

drop policy if exists "membro tira a própria reação" on public.reacoes;
create policy "membro tira a própria reação" on public.reacoes
  for delete to authenticated
  using (membro_id = public.membro_atual_id());

revoke all on public.reacoes from anon;
grant select, insert, delete on public.reacoes to authenticated;
