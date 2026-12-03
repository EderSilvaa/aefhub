-- AEF Hub: ficha "Quero me voluntariar" do site público entra direto em voluntarios (status 'novo', origem 'site').
-- Depende de 002_voluntarios.sql e 009_reconhecimento.sql (coluna whatsapp).
-- Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo sem problema.

-- 1. O que o site traz e a tabela ainda não guardava.
alter table public.voluntarios add column if not exists email text;
alter table public.voluntarios add column if not exists interesse_site text;   -- área escolhida no site (a área do Hub o RH define)
alter table public.voluntarios add column if not exists mensagem_site text;
alter table public.voluntarios add column if not exists aceite_dados_em timestamptz; -- quando aceitou o uso dos dados (LGPD)

-- 2. A única porta do site para o banco: só grava, nunca lê, e confere tudo antes.
--    Devolve 'ok' (cadastro novo) ou 'ja_cadastrado' (o WhatsApp já está na base).
create or replace function public.cadastrar_voluntario_site(
  p_nome text,
  p_email text,
  p_whatsapp text,
  p_interesse text,
  p_mensagem text,
  p_aceite boolean
)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_nome text := left(regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g'), 120);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_tel text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_interesse text := nullif(left(trim(coalesce(p_interesse, '')), 80), '');
  v_mensagem text := nullif(left(trim(coalesce(p_mensagem, '')), 1000), '');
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

  -- trava contra robôs: no máximo 30 fichas do site a cada 10 minutos
  if (select count(*) from voluntarios where origem = 'site' and criado_em > now() - interval '10 minutes') >= 30 then
    raise exception 'Muitas inscrições agora. Tente de novo em alguns minutos.';
  end if;

  select id into v_existente from voluntarios where whatsapp = v_tel limit 1;
  if v_existente is not null then
    -- só completa o que estiver em branco: nada que o RH já registrou é sobrescrito
    update voluntarios set
      email = coalesce(email, v_email),
      interesse_site = coalesce(interesse_site, v_interesse),
      mensagem_site = coalesce(mensagem_site, v_mensagem),
      aceite_dados_em = coalesce(aceite_dados_em, now())
    where id = v_existente;
    return 'ja_cadastrado';
  end if;

  insert into voluntarios (nome, email, whatsapp, interesse_site, mensagem_site, aceite_dados_em, origem, status, como_conheceu)
  values (v_nome, v_email, v_tel, v_interesse, v_mensagem, now(), 'site', 'novo', 'Site');
  return 'ok';
end;
$$;

revoke all on function public.cadastrar_voluntario_site(text, text, text, text, text, boolean) from public;
grant execute on function public.cadastrar_voluntario_site(text, text, text, text, text, boolean) to anon, authenticated;
