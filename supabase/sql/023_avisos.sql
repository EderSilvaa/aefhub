-- AEF Hub: avisos no Mural. Qualquer membro escreve um aviso para a equipe;
-- pode fixar no topo do Mural por alguns dias. Quem escreveu (ou o Super Admin) apaga.
-- Depende de 001_membros.sql e 004_operacoes.sql. Pode rodar de novo sem problema.

create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  texto text not null check (length(trim(texto)) between 2 and 1000),
  fixado_ate timestamptz,
  criado_por bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  criado_em timestamptz not null default now()
);

create index if not exists avisos_criado_em on public.avisos (criado_em desc);

alter table public.avisos enable row level security;

drop policy if exists "membros veem avisos" on public.avisos;
create policy "membros veem avisos" on public.avisos
  for select to authenticated
  using (public.membro_atual_id() is not null);

drop policy if exists "membros escrevem avisos" on public.avisos;
create policy "membros escrevem avisos" on public.avisos
  for insert to authenticated
  with check (public.membro_atual_id() is not null and criado_por = public.membro_atual_id()
    and (fixado_ate is null or fixado_ate <= now() + interval '31 days'));

drop policy if exists "autor ou admin apaga aviso" on public.avisos;
create policy "autor ou admin apaga aviso" on public.avisos
  for delete to authenticated
  using (criado_por = public.membro_atual_id() or public.eh_super_admin());

revoke all on public.avisos from anon;
grant select, insert, delete on public.avisos to authenticated;
