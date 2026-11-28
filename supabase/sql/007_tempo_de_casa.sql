-- AEF Hub: desde quando cada organizador está no Amor em Foco (selo de tempo de casa).
-- Depende de 004_operacoes.sql. Cole no Supabase: SQL Editor > New query > Run.

-- 1. A data em que a pessoa entrou no Amor em Foco (não a do cadastro no sistema).
alter table public.membros add column no_amor_desde date;

-- 2. Cada organizador informa a própria data. A função só mexe nesse campo,
-- então quem não é admin continua sem poder alterar o resto do cadastro.
create or replace function public.definir_entrada(p_data date)
returns date
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := public.membro_atual_id();
begin
  if v_id is null then
    raise exception 'Membro não encontrado.' using errcode = 'P0001';
  end if;
  if p_data is not null and (p_data > current_date or p_data < date '2000-01-01') then
    raise exception 'Informe uma data entre 2000 e hoje.' using errcode = 'P0001';
  end if;
  update public.membros set no_amor_desde = p_data where id = v_id;
  return p_data;
end;
$$;

revoke all on function public.definir_entrada(date) from anon, public;
grant execute on function public.definir_entrada(date) to authenticated;
