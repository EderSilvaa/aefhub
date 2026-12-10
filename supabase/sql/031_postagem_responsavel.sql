-- AEF Hub: postagem do calendário editorial com uma pessoa do time de Marketing como responsável.
-- A pessoa vê no sino que foi colocada na postagem e é lembrada quando a data está chegando.
-- Depende de 011_marketing.sql. Pode rodar de novo sem problema.

-- 1. Quem é o responsável (além do nome, que continua guardado para mostrar).
alter table public.marketing_posts
  add column if not exists responsavel_id bigint references public.membros (id) on delete set null;

create index if not exists marketing_posts_responsavel on public.marketing_posts (responsavel_id, data_agendada);

-- 2. O time de Marketing, para escolher o responsável: quem tem o módulo Marketing.
create or replace function public.time_marketing()
returns table (id bigint, nome text)
language sql stable security definer set search_path = public
as $$
  select m.id, m.nome
  from public.membros m
  where m.ativo and 'marketing' = any (m.modulos)
    and public.tem_modulo('marketing')   -- só o próprio Marketing consulta
  order by m.nome;
$$;

revoke all on function public.time_marketing() from anon, public;
grant execute on function public.time_marketing() to authenticated;
