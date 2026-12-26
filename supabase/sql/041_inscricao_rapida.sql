-- AEF Hub: inscrição rápida para quem já se inscreveu, e menos fichas repetidas.
-- 1. "Já me inscrevi antes": a pessoa informa só o WhatsApp e o nascimento. O banco responde apenas
--    se achou ou não a ficha: nunca devolve nome, telefone, contato de emergência nem outro dado.
--    Depois de 5 erros em 1 hora (10 em um dia) para o mesmo número, para de responder por um tempo.
-- 2. A inscrição normal passa a reconhecer a ficha antiga mesmo com acento diferente, e marca com a tag
--    "Possível repetida" a ficha nova que tiver nome parecido com o de outra, para o RH conferir.
-- Não apaga nada. Pode rodar de novo sem problema. Rode ANTES de publicar a tela nova.

-- Confere se a função do banco é a que este arquivo espera substituir.
do $$
declare v text;
begin
  select prosrc into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'inscrever_na_acao';
  if v is not null and strpos(v, 'tem_ficha_parecida') = 0
     and md5(regexp_replace(v, '[ \t\r\n]+', '', 'g')) <> 'f1675da1cc232fa174fe09a93b5c2b7b' then
    raise exception 'A inscrição no banco está diferente do arquivo 029. Nada foi mudado: avise o Claude.';
  end if;
end;
$$;

-- As tentativas erradas ficam aqui por um dia, sem o número escrito (só um código dele).
create table if not exists public.tentativas_inscricao (
  id bigint generated always as identity primary key,
  chave text not null,
  em timestamptz not null default now()
);
create index if not exists tentativas_inscricao_chave on public.tentativas_inscricao (chave, em);
alter table public.tentativas_inscricao enable row level security;
revoke all on public.tentativas_inscricao from public, anon, authenticated;

-- Existe outra ficha com nome igual, ou com um nome que é a versão curta do outro?
create or replace function public.tem_ficha_parecida(p_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  with p as (
    select v.id, public.nome_chave(v.nome) as chave, split_part(public.nome_chave(v.nome), ' ', 1) as primeiro,
           array(select w from unnest(string_to_array(public.nome_chave(v.nome), ' ')) w
                  where w not in ('da', 'de', 'do', 'das', 'dos', 'e')) as palavras
      from public.voluntarios v
  )
  select exists (
    select 1 from p n join p a on a.id <> n.id and a.primeiro = n.primeiro
     where n.id = p_id
       and (n.chave = a.chave
            or (cardinality(n.palavras) >= 2 and cardinality(a.palavras) >= 2
                and (n.palavras <@ a.palavras or a.palavras <@ n.palavras)))
  );
$$;

-- A ficha pelo WhatsApp e nascimento, contando as tentativas erradas. Só as funções abaixo usam.
create or replace function public.ficha_da_inscricao_rapida(p_whatsapp text, p_nascimento date, out situacao text, out ficha uuid)
language plpgsql security definer set search_path = public
as $$
declare
  v_tel text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_chave text;
  v_achadas uuid[];
begin
  if length(v_tel) in (12, 13) and v_tel like '55%' then
    v_tel := substr(v_tel, 3);
  end if;
  if length(v_tel) not in (10, 11) then
    raise exception 'Digite um WhatsApp válido, com DDD.' using errcode = 'P0001';
  end if;
  if length(v_tel) = 10 and substr(v_tel, 3, 1) in ('6', '7', '8', '9') then
    v_tel := substr(v_tel, 1, 2) || '9' || substr(v_tel, 3);
  end if;
  if p_nascimento is null then
    raise exception 'Confira sua data de nascimento.' using errcode = 'P0001';
  end if;

  v_chave := md5('inscricao:' || v_tel);
  perform pg_advisory_xact_lock(hashtext(v_chave)); -- uma tentativa por vez para cada número
  delete from public.tentativas_inscricao where em < now() - interval '1 day';
  if (select count(*) from public.tentativas_inscricao where chave = v_chave and em > now() - interval '1 hour') >= 5
     or (select count(*) from public.tentativas_inscricao where chave = v_chave) >= 10
     or (select count(*) from public.tentativas_inscricao where em > now() - interval '1 hour') >= 300 then
    situacao := 'espere';
    return;
  end if;

  select array_agg(id) into v_achadas from public.voluntarios
   where nascimento = p_nascimento and genero is not null
     and length(trim(coalesce(contato_emergencia, ''))) between 1 and 120
     and (whatsapp = v_tel or (length(v_tel) = 11 and substr(v_tel, 3, 1) = '9' and whatsapp = substr(v_tel, 1, 2) || substr(v_tel, 4)));
  if coalesce(cardinality(v_achadas), 0) <> 1 then
    insert into public.tentativas_inscricao (chave) values (v_chave);
    situacao := 'nao_achei';
    return;
  end if;
  situacao := 'achei';
  ficha := v_achadas[1];
end;
$$;

-- Passo 1 da tela: responde só 'achei', 'nao_achei' ou 'espere'.
create or replace function public.conferir_inscricao_rapida(p_acao uuid, p_whatsapp text, p_nascimento date)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.acao_publica(p_acao) a where a.abertas) then
    raise exception 'As inscrições desta ação estão fechadas.' using errcode = 'P0001';
  end if;
  return (select f.situacao from public.ficha_da_inscricao_rapida(p_whatsapp, p_nascimento) f);
end;
$$;

-- Passo 2: inscreve com os dados que já estão na ficha. Confere tudo de novo.
create or replace function public.inscrever_rapido(
  p_acao uuid, p_whatsapp text, p_nascimento date, p_experiencia text, p_autoriza_imagem boolean, p_respostas jsonb default '{}'::jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_situacao text;
  v_ficha uuid;
  v public.voluntarios;
begin
  if not exists (select 1 from public.acao_publica(p_acao) a where a.abertas) then
    raise exception 'As inscrições desta ação estão fechadas.' using errcode = 'P0001';
  end if;
  select f.situacao, f.ficha into v_situacao, v_ficha from public.ficha_da_inscricao_rapida(p_whatsapp, p_nascimento) f;
  if v_situacao <> 'achei' then
    return v_situacao;
  end if;
  select * into v from public.voluntarios where id = v_ficha;
  return public.inscrever_na_acao(p_acao, v.nome, v.whatsapp, v.nascimento, v.genero, v.contato_emergencia,
                                  p_experiencia, p_autoriza_imagem, p_respostas);
end;
$$;

-- A inscrição normal: igual à do 029, com a busca da ficha melhorada.
create or replace function public.inscrever_na_acao(
  p_acao uuid, p_nome text, p_whatsapp text, p_nascimento date, p_genero text,
  p_emergencia text, p_experiencia text, p_autoriza_imagem boolean, p_respostas jsonb default '{}'::jsonb)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_nome text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
  v_tel text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_tel_antigo text; -- o mesmo celular sem o 9, como pode estar guardado em fichas antigas
  v_emerg text := nullif(trim(coalesce(p_emergencia, '')), '');
  v_idade integer;
  v_vol uuid;
  v_form jsonb;
  v_q jsonb;
  v_val jsonb;
  v_resp jsonb := '{}'::jsonb;
begin
  select formulario into v_form from public.acoes
   where id = p_acao and inscricoes_abertas and status not in ('concluída', 'cancelada')
     and (coalesce(formulario ->> 'fechaEm', '') = '' or (formulario ->> 'fechaEm')::timestamptz > now());
  if not found then
    raise exception 'As inscrições desta ação estão fechadas.' using errcode = 'P0001';
  end if;

  if length(v_nome) < 3 or length(v_nome) > 120 then
    raise exception 'Digite seu nome completo.' using errcode = 'P0001';
  end if;
  if length(v_tel) in (12, 13) and v_tel like '55%' then
    v_tel := substr(v_tel, 3);
  end if;
  if length(v_tel) not in (10, 11) then
    raise exception 'Digite um WhatsApp válido, com DDD.' using errcode = 'P0001';
  end if;
  -- celular com 8 dígitos: coloca o 9 na frente
  if length(v_tel) = 10 and substr(v_tel, 3, 1) in ('6', '7', '8', '9') then
    v_tel := substr(v_tel, 1, 2) || '9' || substr(v_tel, 3);
  end if;
  v_tel_antigo := case when length(v_tel) = 11 and substr(v_tel, 3, 1) = '9'
                       then substr(v_tel, 1, 2) || substr(v_tel, 4) end;

  v_idade := extract(year from age(current_date, p_nascimento));
  if p_nascimento is null or v_idade < 12 or v_idade > 100 then
    raise exception 'Confira sua data de nascimento.' using errcode = 'P0001';
  end if;
  if p_genero is null or p_genero not in ('feminino', 'masculino', 'outro', 'prefiro_nao_dizer') then
    raise exception 'Escolha uma opção de gênero.' using errcode = 'P0001';
  end if;
  if p_experiencia is null or p_experiencia not in ('cafe_rua', 'outra_acao', 'primeira_vez') then
    raise exception 'Conte se você já participou de alguma ação.' using errcode = 'P0001';
  end if;
  if v_emerg is null or length(v_emerg) > 120 then
    raise exception 'Digite um contato de emergência.' using errcode = 'P0001';
  end if;

  -- mesma pessoa com outro número: mesmo nome completo e mesmo nascimento já inscritos nesta ação
  if exists (
    select 1 from public.inscricoes i join public.voluntarios v on v.id = i.voluntario_id
     where i.acao_id = p_acao and v.nascimento = p_nascimento and public.nome_chave(v.nome) = public.nome_chave(v_nome)
  ) then
    return 'ja_inscrito';
  end if;

  for v_q in select value from jsonb_array_elements(coalesce(v_form -> 'perguntas', '[]'::jsonb)) loop
    v_val := coalesce(p_respostas, '{}'::jsonb) -> (v_q ->> 'id');
    if v_val is null or v_val = 'null'::jsonb or v_val = '""'::jsonb or v_val = '[]'::jsonb then
      if coalesce((v_q ->> 'obrigatoria')::boolean, false) then
        raise exception 'Responda: %', v_q ->> 'texto' using errcode = 'P0001';
      end if;
      continue;
    end if;
    if v_q ->> 'tipo' = 'varias' then
      if jsonb_typeof(v_val) <> 'array' or exists (select 1 from jsonb_array_elements(v_val) e where not (v_q -> 'opcoes') @> jsonb_build_array(e.value)) then
        raise exception 'Confira a resposta de: %', v_q ->> 'texto' using errcode = 'P0001';
      end if;
    elsif v_q ->> 'tipo' = 'uma' then
      if not (v_q -> 'opcoes') @> jsonb_build_array(v_val) then
        raise exception 'Confira a resposta de: %', v_q ->> 'texto' using errcode = 'P0001';
      end if;
    elsif v_q ->> 'tipo' = 'simnao' then
      if v_val not in ('"sim"'::jsonb, '"nao"'::jsonb) then
        raise exception 'Confira a resposta de: %', v_q ->> 'texto' using errcode = 'P0001';
      end if;
    else
      if jsonb_typeof(v_val) <> 'string' or length(v_val #>> '{}') > 500 then
        raise exception 'Resposta muito longa em: %', v_q ->> 'texto' using errcode = 'P0001';
      end if;
    end if;
    v_resp := v_resp || jsonb_build_object(v_q ->> 'id', v_val);
  end loop;

  -- a ficha pelo número (com ou sem o 9)
  select id into v_vol from public.voluntarios where whatsapp = v_tel;
  if v_vol is null and v_tel_antigo is not null then
    select id into v_vol from public.voluntarios where whatsapp = v_tel_antigo;
  end if;
  if v_vol is null then
    select id into v_vol from public.voluntarios
     where coalesce(whatsapp, '') = '' and public.nome_chave(nome) = public.nome_chave(v_nome)
       and (nascimento is null or nascimento = p_nascimento)
       and (select count(*) from public.voluntarios w
             where coalesce(w.whatsapp, '') = '' and public.nome_chave(w.nome) = public.nome_chave(v_nome)) = 1;
    if v_vol is not null then
      update public.voluntarios set whatsapp = v_tel where id = v_vol;
    end if;
  end if;

  if v_vol is null then
    insert into public.voluntarios (nome, whatsapp, nascimento, genero, contato_emergencia, idade_cadastro, origem, autoriza_imagem)
    values (v_nome, v_tel, p_nascimento, p_genero, v_emerg, v_idade, 'inscricao', coalesce(p_autoriza_imagem, false))
    returning id into v_vol;
    -- nome parecido com o de outra ficha: marca para o RH conferir (não junta sozinho)
    if public.tem_ficha_parecida(v_vol) then
      update public.voluntarios set tags = array_append(tags, 'Possível repetida') where id = v_vol;
    end if;
  else
    update public.voluntarios
       set nascimento = coalesce(nascimento, p_nascimento),
           genero = coalesce(genero, p_genero),
           -- só troca o contato de emergência se o nascimento confirma que é a mesma pessoa
           contato_emergencia = case when nascimento = p_nascimento then v_emerg else coalesce(contato_emergencia, v_emerg) end,
           autoriza_imagem = coalesce(p_autoriza_imagem, false)
     where id = v_vol;
  end if;

  insert into public.inscricoes (acao_id, voluntario_id, experiencia, autoriza_imagem, respostas)
  values (p_acao, v_vol, p_experiencia, coalesce(p_autoriza_imagem, false), v_resp)
  on conflict (acao_id, voluntario_id) do nothing;
  if not found then
    return 'ja_inscrito';
  end if;
  return 'ok';
end;
$$;

-- Quem pode usar: as duas da tela ficam abertas para a página pública; as de apoio, para ninguém de fora.
revoke execute on function public.tem_ficha_parecida(uuid) from public, anon, authenticated;
revoke execute on function public.ficha_da_inscricao_rapida(text, date) from public, anon, authenticated;
grant execute on function public.conferir_inscricao_rapida(uuid, text, date) to anon, authenticated;
grant execute on function public.inscrever_rapido(uuid, text, date, text, boolean, jsonb) to anon, authenticated;
grant execute on function public.inscrever_na_acao(uuid, text, text, date, text, text, text, boolean, jsonb) to anon, authenticated;

-- Conferência: as 7 funções das páginas públicas, e só elas, abertas sem login
select p.proname as funcao_aberta_sem_login
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
 order by 1;
