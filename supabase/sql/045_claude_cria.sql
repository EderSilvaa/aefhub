-- AEF Hub: o conector do Claude passa a poder CRIAR quatro coisas, se a pessoa permitir:
-- pedido ao Marketing, aviso no mural, ação nova e o rascunho do Plano de Ação.
-- Não apaga nem muda nenhum dado que já existe. Pode rodar de novo sem problema.
--
-- Como é seguro:
-- - roda com o login da pessoa, então valem as mesmas regras do Hub (RLS);
-- - só funciona para quem permitiu, no próprio Hub. O Claude não consegue dar essa permissão a si mesmo;
-- - são dois passos: o primeiro só confere e devolve um código; só grava com esse código e os mesmos dados;
-- - tem limite por dia, e a mesma coisa não é criada duas vezes no mesmo dia;
-- - o plano só entra se a ação ainda não tem plano: nada é escrito por cima;
-- - tudo o que foi criado fica registrado em claude_criacoes, e ninguém apaga esse registro pelo Hub.

-- 1. Quem deixou o Claude criar em seu nome.
create table if not exists public.claude_permissoes (
  membro_id bigint primary key default public.membro_atual_id() references public.membros (id) on delete cascade,
  pode_criar boolean not null default false,
  mudou_em timestamptz not null default now()
);
alter table public.claude_permissoes enable row level security;

-- O login dado a um aplicativo (o Claude) carrega "client_id". O login normal do Hub, não.
create or replace function public.login_de_aplicativo()
returns boolean
language sql stable set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'client_id', '') <> '';
$$;

drop policy if exists "cada um vê a própria permissão" on public.claude_permissoes;
create policy "cada um vê a própria permissão" on public.claude_permissoes
  for select to authenticated using (membro_id = public.membro_atual_id());
drop policy if exists "cada um permite pelo Hub" on public.claude_permissoes;
create policy "cada um permite pelo Hub" on public.claude_permissoes
  for insert to authenticated with check (membro_id = public.membro_atual_id() and not public.login_de_aplicativo());
drop policy if exists "cada um muda pelo Hub" on public.claude_permissoes;
create policy "cada um muda pelo Hub" on public.claude_permissoes
  for update to authenticated
  using (membro_id = public.membro_atual_id() and not public.login_de_aplicativo())
  with check (membro_id = public.membro_atual_id() and not public.login_de_aplicativo());
revoke all on public.claude_permissoes from anon, authenticated;
grant select, insert, update on public.claude_permissoes to authenticated;

-- 2. O registro do que foi criado pelo Claude.
create table if not exists public.claude_criacoes (
  id bigint generated always as identity primary key,
  membro_id bigint not null default public.membro_atual_id() references public.membros (id) on delete cascade,
  tipo text not null check (tipo in ('pedido_marketing', 'aviso', 'acao', 'plano')),
  item_id text not null,
  titulo text not null,
  codigo text not null,
  criado_em timestamptz not null default now(),
  unique (membro_id, codigo)
);
create index if not exists claude_criacoes_membro on public.claude_criacoes (membro_id, criado_em desc);
alter table public.claude_criacoes enable row level security;
drop policy if exists "cada um vê o que criou pelo Claude" on public.claude_criacoes;
create policy "cada um vê o que criou pelo Claude" on public.claude_criacoes
  for select to authenticated using (membro_id = public.membro_atual_id() or public.eh_super_admin());
drop policy if exists "cada um registra o que criou" on public.claude_criacoes;
create policy "cada um registra o que criou" on public.claude_criacoes
  for insert to authenticated with check (membro_id = public.membro_atual_id());
revoke all on public.claude_criacoes from anon, authenticated;
grant select, insert on public.claude_criacoes to authenticated;

-- 3. Conferir (sem p_codigo) e criar (com o p_codigo que a conferência devolveu).
create or replace function public.criar_pelo_claude(p_tipo text, p_dados jsonb, p_codigo text default null)
returns jsonb
language plpgsql security invoker set search_path = public
as $$
declare
  v_eu bigint := public.membro_atual_id();
  v_hoje date := (now() at time zone 'America/Belem')::date;
  v_limite integer;
  v_hoje_ja integer;
  v jsonb;            -- os dados já conferidos e limpos: é isto que a pessoa vê e é isto que é gravado
  v_titulo text;
  v_codigo text;
  v_item text;
  v_acao public.acoes%rowtype;
  v_data date;
  v_dias integer;
  v_texto text;
  v_fontes jsonb;
  v_campo text;
begin
  if v_eu is null then
    raise exception 'O seu login não é de um membro ativo do Hub.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.claude_permissoes where membro_id = v_eu and pode_criar) then
    raise exception 'Você ainda não deixou o Claude criar coisas em seu nome. Abra o Hub, toque na sua foto e, em "Claude", toque em "Pode criar por mim".' using errcode = 'P0001';
  end if;
  p_dados := coalesce(p_dados, '{}'::jsonb);

  if p_tipo = 'pedido_marketing' then
    v_limite := 10;
    v := jsonb_build_object(
      'titulo', trim(coalesce(p_dados ->> 'titulo', '')),
      'formato', coalesce(nullif(p_dados ->> 'formato', ''), 'Post estático'),
      'prioridade', coalesce(nullif(p_dados ->> 'prioridade', ''), 'media'),
      'prazo', p_dados ->> 'prazo',
      'descricao', trim(coalesce(p_dados ->> 'descricao', '')));
    if char_length(v ->> 'titulo') not between 3 and 120 then raise exception 'O título do pedido precisa ter de 3 a 120 letras.' using errcode = 'P0001'; end if;
    if v ->> 'formato' not in ('Post estático', 'Carrossel', 'Story', 'Vídeo/Reels', 'Campanha', 'Outro') then raise exception 'Formato desconhecido.' using errcode = 'P0001'; end if;
    if v ->> 'prioridade' not in ('baixa', 'media', 'alta') then raise exception 'A prioridade é baixa, media ou alta.' using errcode = 'P0001'; end if;
    if char_length(v ->> 'descricao') > 2000 then raise exception 'A descrição passou de 2000 letras.' using errcode = 'P0001'; end if;
    v_titulo := v ->> 'titulo';

  elsif p_tipo = 'aviso' then
    v_limite := 3;
    begin v_dias := coalesce(nullif(p_dados ->> 'fixar_dias', '')::integer, 0);
    exception when others then raise exception 'Os dias para fixar precisam ser um número.' using errcode = 'P0001'; end;
    if v_dias not between 0 and 30 then raise exception 'Dá para fixar o aviso por até 30 dias.' using errcode = 'P0001'; end if;
    v := jsonb_build_object('texto', trim(coalesce(p_dados ->> 'texto', '')), 'fixar_dias', v_dias);
    if char_length(v ->> 'texto') not between 2 and 1000 then raise exception 'O aviso precisa ter de 2 a 1000 letras.' using errcode = 'P0001'; end if;
    v_titulo := left(v ->> 'texto', 80);

  elsif p_tipo = 'acao' then
    v_limite := 3;
    if not public.pode_operar() then raise exception 'O seu perfil não cria ações no Hub.' using errcode = 'P0001'; end if;
    v := jsonb_build_object(
      'nome', trim(coalesce(p_dados ->> 'nome', '')),
      'tipo', coalesce(nullif(p_dados ->> 'tipo', ''), 'Outro'),
      'data', p_dados ->> 'data',
      'local', trim(coalesce(p_dados ->> 'local', '')),
      'eu_coordeno', coalesce(p_dados -> 'eu_coordeno', 'true'::jsonb) <> 'false'::jsonb);
    if char_length(v ->> 'nome') not between 3 and 120 then raise exception 'O nome da ação precisa ter de 3 a 120 letras.' using errcode = 'P0001'; end if;
    if v ->> 'tipo' not in ('Ceia de Natal', 'Café de Rua', 'Sopão da Noite', 'Saúde', 'Jurídico', 'Orfanato', 'Lar de Idosos', 'Autismo', 'Arrecadação', 'Educacional', 'Outro') then raise exception 'Tipo de ação desconhecido.' using errcode = 'P0001'; end if;
    if char_length(v ->> 'local') > 200 then raise exception 'O local passou de 200 letras.' using errcode = 'P0001'; end if;
    v_titulo := v ->> 'nome';

  elsif p_tipo = 'plano' then
    v_limite := 10;
    if not public.pode_operar() then raise exception 'O seu perfil não escreve Planos de Ação no Hub.' using errcode = 'P0001'; end if;
    begin select * into v_acao from public.acoes where id = (p_dados ->> 'acao_id')::uuid;
    exception when invalid_text_representation then v_acao := null; end;
    if v_acao.id is null then raise exception 'Ação não encontrada.' using errcode = 'P0001'; end if;
    if v_acao.status in ('concluída', 'cancelada') then raise exception 'Esta ação já foi encerrada.' using errcode = 'P0001'; end if;

  else
    raise exception 'O Claude não cria isso no Hub.' using errcode = 'P0001';
  end if;

  -- as datas: uma data de verdade, de hoje em diante e até dois anos
  if p_tipo in ('pedido_marketing', 'acao') then
    v_campo := case p_tipo when 'acao' then 'data' else 'prazo' end;
    begin v_data := (v ->> v_campo)::date;
    exception when others then v_data := null; end;
    if v_data is null then raise exception 'Diga a data (dia, mês e ano).' using errcode = 'P0001'; end if;
    if v_data < v_hoje then raise exception 'Essa data já passou.' using errcode = 'P0001'; end if;
    if v_data > v_hoje + 730 then raise exception 'Essa data está longe demais. Confira o ano.' using errcode = 'P0001'; end if;
    v := v || jsonb_build_object(v_campo, v_data);
  end if;

  if p_tipo = 'plano' then
    select coalesce(jsonb_agg(f), '[]'::jsonb) into v_fontes
      from jsonb_array_elements_text(case when jsonb_typeof(p_dados -> 'fontes') = 'array' then p_dados -> 'fontes' else '[]'::jsonb end) f
     where f in ('Caixa da AEF', 'Doações', 'Patrocínio', 'Parceiro');
    v := '{}'::jsonb;
    foreach v_campo in array array['objetivo', 'publico', 'equipe', 'logistica', 'parcerias', 'campanha'] loop
      v_texto := trim(coalesce(p_dados ->> v_campo, ''));
      if char_length(v_texto) > 3000 then raise exception 'Um dos textos do plano passou de 3000 letras.' using errcode = 'P0001'; end if;
      if v_texto <> '' then v := v || jsonb_build_object(v_campo, v_texto); end if;
    end loop;
    foreach v_campo in array array['beneficiarios', 'orcamento'] loop
      if coalesce(p_dados ->> v_campo, '') <> '' then
        if p_dados ->> v_campo !~ '^\d{1,9}(\.\d{1,2})?$' then raise exception 'O número de pessoas e o orçamento precisam ser números.' using errcode = 'P0001'; end if;
        v := v || jsonb_build_object(v_campo, (p_dados ->> v_campo)::numeric);
      end if;
    end loop;
    if v_fontes <> '[]'::jsonb then v := v || jsonb_build_object('fontes', v_fontes); end if;
    if v = '{}'::jsonb then raise exception 'O plano está vazio.' using errcode = 'P0001'; end if;
    v_titulo := 'Plano de Ação: ' || v_acao.nome;
  end if;

  v_codigo := left(md5(concat_ws('|', v_eu, v_hoje, p_tipo, coalesce(v_acao.id::text, ''), v::text)), 10);

  -- já criado hoje, igualzinho (o Claude tentou de novo): devolve o que existe, sem repetir
  select item_id into v_item from public.claude_criacoes where membro_id = v_eu and codigo = v_codigo;
  if v_item is not null then
    return jsonb_build_object('situacao', 'ja_criado', 'item_id', v_item, 'dados', v);
  end if;

  if p_tipo = 'plano' and (v_acao.plano_status <> 'rascunho' or exists (
       select 1 from jsonb_each(coalesce(v_acao.plano, '{}'::jsonb)) e
        where e.value not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb))) then
    raise exception 'Esta ação já tem um plano. Para mudar, abra a ação no Hub.' using errcode = 'P0001';
  end if;
  if p_tipo = 'acao' and exists (select 1 from public.acoes a where lower(trim(a.nome)) = lower(v ->> 'nome') and a.data = v_data and a.status <> 'cancelada') then
    raise exception 'Já existe uma ação com esse nome nessa data.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('claude_criacoes'), v_eu::integer); -- dois pedidos juntos não furam o limite
  select count(*) into v_hoje_ja from public.claude_criacoes
   where membro_id = v_eu and tipo = p_tipo and (criado_em at time zone 'America/Belem')::date = v_hoje;
  if v_hoje_ja >= v_limite then
    raise exception 'Você já chegou ao limite de hoje pelo Claude (%). Dá para continuar direto no Hub.', v_limite using errcode = 'P0001';
  end if;

  if p_codigo is null then
    return jsonb_build_object('situacao', 'conferir', 'codigo', v_codigo, 'dados', v, 'acao', v_acao.nome);
  end if;
  if p_codigo <> v_codigo then
    raise exception 'Os dados mudaram depois da conferência. Mostre de novo para a pessoa confirmar.' using errcode = 'P0001';
  end if;

  if p_tipo = 'pedido_marketing' then
    insert into public.marketing_demandas (titulo, setor, formato, prioridade, prazo, descricao)
    select v ->> 'titulo', m.area, v ->> 'formato', v ->> 'prioridade', v_data, nullif(v ->> 'descricao', '') from public.membros m where m.id = v_eu
    returning id::text into v_item;
  elsif p_tipo = 'aviso' then
    insert into public.avisos (texto, fixado_ate) values (v ->> 'texto', case when v_dias > 0 then now() + make_interval(days => v_dias) end)
    returning id::text into v_item;
  elsif p_tipo = 'acao' then
    insert into public.acoes (nome, tipo, data, local, responsavel_id)
    values (v ->> 'nome', v ->> 'tipo', v_data, nullif(v ->> 'local', ''), case when (v ->> 'eu_coordeno')::boolean then v_eu end)
    returning id::text into v_item;
    if (v ->> 'eu_coordeno')::boolean then
      insert into public.participacoes (acao_id, membro_id, papel, coordena) values (v_item::uuid, v_eu, 'organizador', true);
    end if;
  else
    update public.acoes set plano = v where id = v_acao.id and plano_status = 'rascunho' and plano is not distinct from v_acao.plano
    returning id::text into v_item;
    if v_item is null then raise exception 'Não deu para salvar o plano. Ele pode ter sido mudado agora no Hub.' using errcode = 'P0001'; end if;
  end if;

  insert into public.claude_criacoes (tipo, item_id, titulo, codigo) values (p_tipo, v_item, v_titulo, v_codigo);
  return jsonb_build_object('situacao', 'criado', 'item_id', v_item, 'dados', v, 'acao', v_acao.nome);
end;
$$;

revoke all on function public.criar_pelo_claude(text, jsonb, text) from public, anon;
grant execute on function public.criar_pelo_claude(text, jsonb, text) to authenticated;
revoke all on function public.login_de_aplicativo() from public, anon;
grant execute on function public.login_de_aplicativo() to authenticated;

-- Conferência: 2 tabelas, 1 função, e ninguém sem login consegue chamar.
select (select count(*) from pg_tables where schemaname = 'public' and tablename in ('claude_permissoes', 'claude_criacoes')) as tabelas,
       (select count(*) from pg_proc where proname = 'criar_pelo_claude') as funcao,
       has_function_privilege('anon', 'public.criar_pelo_claude(text, jsonb, text)', 'execute') as aberta_sem_login;
