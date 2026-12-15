-- AEF Hub: quando alguém cria uma ação, a equipe recebe a notificação no celular.
-- Usa o mesmo envio dos avisos e votações (SQL 033). Não apaga nem muda dado nenhum.
-- Pode rodar de novo sem problema.

create or replace function public.notificar_acao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.chamar_notificar(jsonb_build_object('tipo', 'acao', 'id', new.id));
  return new;
end; $$;

revoke all on function public.notificar_acao() from anon, authenticated, public;

drop trigger if exists notificar_acao on public.acoes;
create trigger notificar_acao after insert on public.acoes
  for each row execute function public.notificar_acao();

-- Conferência: deve aparecer "notificar_acao".
select tgname from pg_trigger where tgrelid = 'public.acoes'::regclass and tgname = 'notificar_acao';
