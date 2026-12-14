-- AEF Hub: "visto por último" dos membros. Quem está online agora vem do tempo real do Supabase
-- (sem tabela); aqui fica só a hora do último uso do Hub. Pode rodar de novo sem problema.

-- 1. Hora em que o membro usou o Hub pela última vez.
alter table public.membros add column if not exists visto_em timestamptz;

-- 2. O próprio membro marca que está usando o Hub (só a hora, só a própria linha).
create or replace function public.marcar_visto()
returns void
language sql security definer set search_path = public
as $$
  update public.membros set visto_em = now()
  where email = lower(auth.jwt() ->> 'email') and ativo;
$$;

revoke all on function public.marcar_visto() from anon, public;
grant execute on function public.marcar_visto() to authenticated;

-- 3. A lista da equipe passa a trazer o "visto por último", para todos os membros verem.
create or replace view public.equipe as
select id, nome, cargo, area, foto_url, no_amor_desde, aniversario, visto_em
from public.membros
where ativo and public.membro_atual_id() is not null;

revoke all on public.equipe from anon, public;
grant select on public.equipe to authenticated;
