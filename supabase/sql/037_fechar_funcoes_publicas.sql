-- AEF Hub: quem não está logado só pode usar as 5 funções das páginas públicas
-- (inscrição, avaliação e cadastro do site). As outras continuam valendo para a equipe logada.
-- Não apaga nem muda dado nenhum. Pode rodar de novo sem problema.

-- 1. Tira do visitante sem login todas as funções, menos as públicas.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname not in ('acao_publica', 'avaliacao_publica', 'inscrever_na_acao', 'responder_avaliacao', 'cadastrar_voluntario_site')
  loop
    -- quem é da equipe (logado) e o servidor continuam podendo usar, como hoje
    if has_function_privilege('authenticated', f.assinatura::oid, 'execute') then
      execute format('grant execute on function %s to authenticated, service_role', f.assinatura);
    end if;
    execute format('revoke execute on function %s from anon, public', f.assinatura);
  end loop;
end;
$$;

-- 2. Funções criadas daqui para frente já nascem fechadas para quem não está logado.
alter default privileges in schema public revoke execute on functions from anon, public;

-- 3. As 5 funções públicas continuam abertas (e a equipe logada também usa).
grant execute on function public.acao_publica(uuid) to anon, authenticated;
grant execute on function public.avaliacao_publica(uuid) to anon, authenticated;
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('inscrever_na_acao', 'responder_avaliacao', 'cadastrar_voluntario_site')
  loop
    execute format('grant execute on function %s to anon, authenticated', f.assinatura);
  end loop;
end;
$$;

-- 4. Fixa o search_path das 5 funções que o Security Advisor apontou.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('guarda_parecer_plano', 'tags_validas', 'acao_cancelada_nao_finaliza', 'nome_chave', 'inventario_carimbo')
  loop
    execute format('alter function %s set search_path = public', f.assinatura);
  end loop;
end;
$$;

-- Conferência: deve listar só as 5 funções públicas, e a trava de cadastro deve aparecer ligada.
select 'funcao_aberta_sem_login' as o_que, p.proname as item
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
union all
select 'trava_de_cadastro', tgname || case when tgenabled <> 'D' then ' (ligada)' else ' (DESLIGADA)' end
  from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal
order by 1, 2;
