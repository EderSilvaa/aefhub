-- AEF Hub: páginas de avaliação que o RH manda por link (sem login) e relatório de cada setor.
-- Tipos: autoavaliação dos voluntários depois de uma ação, avaliação de setor, ou em branco.
-- As respostas ficam guardadas por 6 meses e depois são apagadas sozinhas.
-- Depende de 004_operacoes.sql e 006_feedback_ocorrencias.sql. Pode rodar de novo sem problema.

-- 1. Quem cria e vê as avaliações: Super Admin, RH e Diretoria.
create or replace function public.gere_avaliacoes()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo and perfil in ('super_admin', 'rh', 'diretoria')
  );
$$;

-- O setor (área) de quem está logado.
create or replace function public.minha_area()
returns text
language sql stable security definer set search_path = public
as $$
  select area from public.membros where id = public.membro_atual_id();
$$;

-- 2. As páginas de avaliação.
create table if not exists public.avaliacoes_form (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('autoavaliacao', 'setor', 'livre')),
  titulo text not null check (length(trim(titulo)) between 3 and 120),
  descricao text check (length(descricao) <= 600),
  acao_id uuid references public.acoes (id) on delete set null,
  setor text,
  perguntas jsonb not null default '[]' check (jsonb_typeof(perguntas) = 'array'),
  aberta boolean not null default true,
  criado_por bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  criado_em timestamptz not null default now()
);

alter table public.avaliacoes_form enable row level security;

drop policy if exists "RH gerencia avaliações" on public.avaliacoes_form;
create policy "RH gerencia avaliações" on public.avaliacoes_form
  for all to authenticated
  using (public.gere_avaliacoes())
  with check (public.gere_avaliacoes());

-- 3. As respostas. Ninguém grava direto: só pela função responder_avaliacao.
create table if not exists public.avaliacoes_resposta (
  id bigint generated always as identity primary key,
  form_id uuid not null references public.avaliacoes_form (id) on delete cascade,
  nome text,
  respostas jsonb not null,
  enviado_em timestamptz not null default now()
);

create index if not exists avaliacoes_resposta_form on public.avaliacoes_resposta (form_id);
create index if not exists avaliacoes_resposta_enviado on public.avaliacoes_resposta (enviado_em);

alter table public.avaliacoes_resposta enable row level security;

drop policy if exists "RH lê respostas" on public.avaliacoes_resposta;
create policy "RH lê respostas" on public.avaliacoes_resposta
  for select to authenticated
  using (public.gere_avaliacoes());

drop policy if exists "RH apaga respostas" on public.avaliacoes_resposta;
create policy "RH apaga respostas" on public.avaliacoes_resposta
  for delete to authenticated
  using (public.gere_avaliacoes());

-- 4. Limpeza: apaga respostas com mais de 6 meses e páginas antigas que ficaram sem respostas.
create or replace function public.limpar_avaliacoes_antigas()
returns void
language sql security definer set search_path = public
as $$
  delete from public.avaliacoes_resposta where enviado_em < now() - interval '6 months';
  delete from public.avaliacoes_form f
  where f.criado_em < now() - interval '6 months'
    and not exists (select 1 from public.avaliacoes_resposta r where r.form_id = f.id);
$$;

revoke all on function public.limpar_avaliacoes_antigas() from public;
grant execute on function public.limpar_avaliacoes_antigas() to authenticated;

-- Se o pg_cron estiver ligado no projeto, a limpeza também roda todo dia às 4h.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('limpar-avaliacoes', '0 4 * * *', 'select public.limpar_avaliacoes_antigas()');
  end if;
exception when others then
  null; -- sem pg_cron a limpeza roda quando alguém responde ou o RH abre a aba
end;
$$;

-- 5. Página pública: o que a pessoa vê ao abrir o link.
create or replace function public.avaliacao_publica(p_form uuid)
returns table (tipo text, titulo text, descricao text, setor text, perguntas jsonb, aberta boolean, acao_nome text, acao_data date)
language sql stable security definer set search_path = public
as $$
  select f.tipo, f.titulo, f.descricao, f.setor, f.perguntas, f.aberta, a.nome, a.data
  from public.avaliacoes_form f
  left join public.acoes a on a.id = f.acao_id
  where f.id = p_form;
$$;

revoke all on function public.avaliacao_publica(uuid) from public;
grant execute on function public.avaliacao_publica(uuid) to anon, authenticated;

-- 6. Enviar uma resposta. Confere se está aberta, as obrigatórias e as notas de 1 a 5,
-- e guarda só as respostas das perguntas que existem.
create or replace function public.responder_avaliacao(p_form uuid, p_nome text, p_respostas jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_form public.avaliacoes_form;
  q jsonb;
  v jsonb;
  limpas jsonb := '{}';
begin
  select * into v_form from public.avaliacoes_form where id = p_form;
  if not found then
    raise exception 'Avaliação não encontrada.' using errcode = 'P0001';
  end if;
  if not v_form.aberta then
    raise exception 'Esta avaliação não está recebendo respostas.' using errcode = 'P0001';
  end if;
  if p_respostas is null or jsonb_typeof(p_respostas) <> 'object' or length(p_respostas::text) > 20000 then
    raise exception 'Respostas inválidas.' using errcode = 'P0001';
  end if;

  for q in select * from jsonb_array_elements(v_form.perguntas) loop
    v := p_respostas -> (q ->> 'id');
    if v is null or v = 'null'::jsonb or v = '""'::jsonb or v = '[]'::jsonb then
      if coalesce((q ->> 'obrigatoria')::boolean, false) then
        raise exception 'Responda: %', q ->> 'texto' using errcode = 'P0001';
      end if;
      continue;
    end if;
    if q ->> 'tipo' = 'nota' and (jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric not in (1, 2, 3, 4, 5)) then
      raise exception 'Nota inválida em: %', q ->> 'texto' using errcode = 'P0001';
    end if;
    if q ->> 'tipo' = 'texto' and length(v #>> '{}') > 2000 then
      raise exception 'Resposta muito longa em: %', q ->> 'texto' using errcode = 'P0001';
    end if;
    limpas := limpas || jsonb_build_object(q ->> 'id', v);
  end loop;

  if limpas = '{}'::jsonb then
    raise exception 'Responda pelo menos uma pergunta.' using errcode = 'P0001';
  end if;

  insert into public.avaliacoes_resposta (form_id, nome, respostas)
  values (p_form, nullif(left(trim(coalesce(p_nome, '')), 120), ''), limpas);

  perform public.limpar_avaliacoes_antigas();
end;
$$;

revoke all on function public.responder_avaliacao(uuid, text, jsonb) from public;
grant execute on function public.responder_avaliacao(uuid, text, jsonb) to anon, authenticated;

-- 7. Relatório do setor. Cada membro tira o do próprio setor; Super Admin, RH e Diretoria tiram de qualquer um.
-- Traz os membros, onde cada um foi escalado no período, os feedbacks enviados e as avaliações
-- do setor respondidas no período (sem o nome de quem respondeu).
create or replace function public.relatorio_setor(p_area text, p_de date, p_ate date)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  resultado jsonb;
begin
  if not (public.gere_avaliacoes() or lower(trim(coalesce(public.minha_area(), ''))) = lower(trim(p_area))) then
    raise exception 'Você só pode tirar o relatório do seu setor.' using errcode = '42501';
  end if;

  with m as (
    select id, nome, coalesce(cargo, '') as cargo from public.membros where ativo and area = p_area
  ), e as (
    select p.membro_id, a.id as acao_id, a.nome as acao_nome, a.data, a.status = 'concluída' as concluida, p.presenca
    from public.participacoes p
    join public.acoes a on a.id = p.acao_id
    where p.membro_id in (select id from m) and a.data between p_de and p_ate
  ), fb as (
    select f.membro_id, f.acao_id from public.feedbacks_acao f
    where f.membro_id in (select id from m) and f.acao_id in (select acao_id from e)
  ), fo as (
    select id, tipo, titulo, descricao, setor, perguntas, aberta, criado_em
    from public.avaliacoes_form where tipo = 'setor' and setor = p_area
  ), r as (
    select r.form_id, r.respostas, r.enviado_em
    from public.avaliacoes_resposta r
    where r.form_id in (select id from fo) and r.enviado_em::date between p_de and p_ate
  )
  select jsonb_build_object(
    'membros', coalesce((select jsonb_agg(to_jsonb(m) order by m.nome) from m), '[]'),
    'escalas', coalesce((select jsonb_agg(to_jsonb(e)) from e), '[]'),
    'feedbacks', coalesce((select jsonb_agg(to_jsonb(fb)) from fb), '[]'),
    'formularios', coalesce((select jsonb_agg(to_jsonb(fo)) from fo), '[]'),
    'respostas', coalesce((select jsonb_agg(to_jsonb(r)) from r), '[]')
  ) into resultado;
  return resultado;
end;
$$;

revoke all on function public.relatorio_setor(text, date, date) from public;
grant execute on function public.relatorio_setor(text, date, date) to authenticated;
