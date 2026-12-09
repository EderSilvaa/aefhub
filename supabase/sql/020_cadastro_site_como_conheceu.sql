-- AEF Hub: a ficha do site passa a perguntar "Como conheceu o Amor em Foco?" (opcional).
-- Depende de 013_cadastro_site_campos.sql. Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo sem problema.
-- A resposta vai para "como_conheceu"; sem resposta, continua "Site". O site antigo (sem a pergunta) segue funcionando.

drop function if exists public.cadastrar_voluntario_site(text, text, text, text, text, boolean);
drop function if exists public.cadastrar_voluntario_site(text, text, text, text, text, boolean, text);

create or replace function public.cadastrar_voluntario_site(
  p_nome text,
  p_email text,
  p_whatsapp text,
  p_emergencia text,
  p_profissao text,
  p_aceite boolean,
  p_como_conheceu text default null
)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_nome text := left(regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g'), 120);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_tel text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_emergencia text := left(regexp_replace(trim(coalesce(p_emergencia, '')), '\s+', ' ', 'g'), 120);
  v_profissao text := left(regexp_replace(trim(coalesce(p_profissao, '')), '\s+', ' ', 'g'), 80);
  -- só aceita as opções do formulário; vazio ou outra coisa vira "Site"
  v_como text := case trim(coalesce(p_como_conheceu, ''))
    when 'instagram' then 'Instagram'
    when 'indicacao' then 'Indicação de amigo ou voluntário'
    when 'google' then 'Google'
    when 'acao' then 'Em uma ação do Amor em Foco'
    when 'midia' then 'TV ou notícia'
    when 'outro' then 'Outro'
    else 'Site'
  end;
  v_existente uuid;
begin
  if not coalesce(p_aceite, false) then
    raise exception 'Para enviar, autorize o uso dos seus dados para contato.';
  end if;
  if length(v_nome) < 3 then
    raise exception 'Escreva seu nome completo.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160 then
    raise exception 'Confira o seu e-mail.';
  end if;
  v_tel := regexp_replace(v_tel, '^55(?=\d{10,11}$)', '');
  if v_tel !~ '^\d{10,11}$' then
    raise exception 'Confira o seu WhatsApp, com DDD.';
  end if;
  if length(regexp_replace(v_emergencia, '\D', '', 'g')) < 10 then
    raise exception 'No contato de emergência, coloque o nome e o telefone com DDD.';
  end if;
  if length(v_profissao) < 2 then
    raise exception 'Conte qual é a sua profissão ou ocupação.';
  end if;

  -- trava contra robôs: no máximo 30 fichas do site a cada 10 minutos
  if (select count(*) from voluntarios where origem = 'site' and criado_em > now() - interval '10 minutes') >= 30 then
    raise exception 'Muitas inscrições agora. Tente de novo em alguns minutos.';
  end if;

  select id into v_existente from voluntarios where whatsapp = v_tel limit 1;
  if v_existente is not null then
    -- só completa o que estiver em branco: nada que o RH já registrou é sobrescrito
    update voluntarios set
      email = coalesce(email, v_email),
      contato_emergencia = coalesce(contato_emergencia, v_emergencia),
      formacao = coalesce(formacao, v_profissao),
      aceite_dados_em = coalesce(aceite_dados_em, now()),
      como_conheceu = case when coalesce(como_conheceu, '') in ('', 'Site') then v_como else como_conheceu end
    where id = v_existente;
    return 'ja_cadastrado';
  end if;

  insert into voluntarios (nome, email, whatsapp, contato_emergencia, formacao, aceite_dados_em, origem, status, como_conheceu)
  values (v_nome, v_email, v_tel, v_emergencia, v_profissao, now(), 'site', 'novo', v_como);
  return 'ok';
end;
$$;

revoke all on function public.cadastrar_voluntario_site(text, text, text, text, text, boolean, text) from public;
grant execute on function public.cadastrar_voluntario_site(text, text, text, text, text, boolean, text) to anon, authenticated;
