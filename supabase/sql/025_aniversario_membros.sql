-- AEF Hub: aniversário dos membros. Cada um informa o dia e o mês no próprio perfil
-- (o ano não é pedido). No dia, o Mural deseja feliz aniversário e o nome ganha um chapéu de festa.
-- Depende de 004_operacoes.sql e 024. Pode rodar de novo sem problema.

-- 1. Dia e mês, no formato MM-DD (ex.: 03-15 para 15 de março).
alter table public.membros add column if not exists aniversario text
  check (aniversario ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');

-- 2. Cada membro grava só o próprio aniversário.
create or replace function public.definir_aniversario(p_aniversario text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := public.membro_atual_id();
begin
  if v_id is null then
    raise exception 'Membro não encontrado.' using errcode = 'P0001';
  end if;
  if p_aniversario is not null and p_aniversario !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
    raise exception 'Data de aniversário inválida.' using errcode = 'P0001';
  end if;
  update public.membros set aniversario = p_aniversario where id = v_id;
  return p_aniversario;
end;
$$;

revoke all on function public.definir_aniversario(text) from anon, public;
grant execute on function public.definir_aniversario(text) to authenticated;

-- 3. A lista da equipe passa a trazer o aniversário (só dia e mês), para o Mural.
create or replace view public.equipe as
select id, nome, cargo, area, foto_url, no_amor_desde, aniversario
from public.membros
where ativo and public.membro_atual_id() is not null;

revoke all on public.equipe from anon, public;
grant select on public.equipe to authenticated;
