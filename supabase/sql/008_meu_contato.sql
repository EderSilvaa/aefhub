-- AEF Hub: cada membro atualiza o próprio telefone e cidade pelo perfil.
-- Depende de 004_operacoes.sql. Cole no Supabase: SQL Editor > New query > Run.
-- O e-mail continua só com Super Admin e RH, porque é ele que libera o login.

create or replace function public.atualizar_meu_contato(p_telefone text, p_cidade text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := public.membro_atual_id();
begin
  if v_id is null then
    raise exception 'Membro não encontrado.' using errcode = 'P0001';
  end if;
  update public.membros
     set telefone = nullif(trim(p_telefone), ''),
         cidade = nullif(trim(p_cidade), '')
   where id = v_id;
end;
$$;

revoke all on function public.atualizar_meu_contato(text, text) from anon, public;
grant execute on function public.atualizar_meu_contato(text, text) to authenticated;
