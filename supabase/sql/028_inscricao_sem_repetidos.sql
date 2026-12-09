-- AEF Hub: trava contra inscrição repetida na mesma ação.
-- Antes só o mesmo WhatsApp era barrado. Agora também:
--   1. o mesmo número escrito sem o 9 na frente (ex.: (91) 8888-7777 = (91) 98888-7777);
--   2. o mesmo nome completo (sem ligar para acento e maiúscula) com a mesma data de nascimento.
-- E ação cancelada não aceita inscrição.

-- nome sem acento, minúsculo e com um espaço só entre as palavras
create or replace function public.nome_chave(p_nome text)
returns text
language sql
immutable
as $$
  select lower(translate(
    regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g'),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'
  ));
$$;

create or replace function public.acao_publica(p_acao uuid)
returns table(nome text, tipo text, data date, local text, descricao text, capa_path text, abertas boolean, concluida boolean, formulario jsonb)
language sql
stable
security definer
set search_path to 'public'
as $$
  select nome, tipo, data, local, descricao_publica, capa_path,
         inscricoes_abertas and status not in ('concluída', 'cancelada'),
         status in ('concluída', 'cancelada'),
         formulario
  from public.acoes where id = p_acao;
$$;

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
   where id = p_acao and inscricoes_abertas and status not in ('concluída', 'cancelada');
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
     where whatsapp is null and lower(nome) = lower(v_nome)
       and (select count(*) from public.voluntarios w where w.whatsapp is null and lower(w.nome) = lower(v_nome)) = 1;
    if v_vol is not null then
      update public.voluntarios set whatsapp = v_tel where id = v_vol;
    end if;
  end if;

  if v_vol is null then
    insert into public.voluntarios (nome, whatsapp, nascimento, genero, contato_emergencia, idade_cadastro, origem, autoriza_imagem)
    values (v_nome, v_tel, p_nascimento, p_genero, v_emerg, v_idade, 'inscricao', coalesce(p_autoriza_imagem, false))
    returning id into v_vol;
  else
    update public.voluntarios
       set nascimento = coalesce(nascimento, p_nascimento),
           genero = coalesce(genero, p_genero),
           contato_emergencia = coalesce(contato_emergencia, v_emerg),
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
