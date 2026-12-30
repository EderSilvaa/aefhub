-- 047: guarda no Hub uma cópia de quem preenche os formulários de Doação e de Parceria do site.
-- Só cria coisas novas. Não apaga nem muda nada que já existe. Pode rodar de novo sem problema.
--
-- Quem vê a lista: Diretoria, Financeiro, RH e Super Admin (são telefones de doadores e empresas).
-- O site só consegue ENVIAR um contato. Ele nunca lê a lista.

create table if not exists public.contatos_site (
  id uuid primary key default gen_random_uuid(),
  formulario text not null check (formulario in ('doacao', 'parceria')),
  nome text not null,
  telefone text not null,
  empresa text,
  email text,
  interesse text,
  mensagem text,
  situacao text not null default 'novo' check (situacao in ('novo', 'conversa', 'resolvido')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists contatos_site_criado_em on public.contatos_site (criado_em desc);

alter table public.contatos_site enable row level security;
revoke all on public.contatos_site from anon, authenticated;
grant select, delete on public.contatos_site to authenticated;
grant update (situacao, atualizado_em) on public.contatos_site to authenticated;

create or replace function public.ve_contatos_site()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo
      and perfil in ('super_admin', 'diretoria', 'financeiro', 'rh')
  );
$$;

drop policy if exists "Ver contatos do site" on public.contatos_site;
create policy "Ver contatos do site" on public.contatos_site
  for select to authenticated using (public.ve_contatos_site());
drop policy if exists "Marcar contatos do site" on public.contatos_site;
create policy "Marcar contatos do site" on public.contatos_site
  for update to authenticated using (public.ve_contatos_site()) with check (public.ve_contatos_site());
drop policy if exists "Apagar contatos do site" on public.contatos_site;
create policy "Apagar contatos do site" on public.contatos_site
  for delete to authenticated using (public.ve_contatos_site());

-- O que o site chama, sem login. Confere os campos, limita a quantidade e não devolve nada da lista.
create or replace function public.registrar_contato_site(
  p_formulario text,
  p_nome text,
  p_telefone text,
  p_interesse text default null,
  p_empresa text default null,
  p_email text default null,
  p_mensagem text default null
)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_nome text := left(regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g'), 120);
  v_tel text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if p_formulario is null or p_formulario not in ('doacao', 'parceria') then
    raise exception 'Formulário desconhecido.';
  end if;
  if length(v_nome) < 2 then raise exception 'Escreva o seu nome.'; end if;
  if v_tel !~ '^\d{8,15}$' then raise exception 'Confira o seu telefone, com DDD.'; end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160) then
    raise exception 'Confira o seu e-mail.';
  end if;

  -- um envio por vez, para o limite e a trava de repetidos valerem de verdade
  perform pg_advisory_xact_lock(47001);

  -- clicou duas vezes: fica um contato só
  if exists (select 1 from contatos_site where telefone = v_tel and formulario = p_formulario
             and criado_em > now() - interval '10 minutes') then
    return 'ok';
  end if;
  -- trava contra robôs: no máximo 20 contatos a cada 10 minutos
  if (select count(*) from contatos_site where criado_em > now() - interval '10 minutes') >= 20 then
    raise exception 'Muitos envios agora. Tente de novo em alguns minutos.';
  end if;

  insert into contatos_site (formulario, nome, telefone, interesse, empresa, email, mensagem)
  values (p_formulario, v_nome, v_tel,
    nullif(left(trim(coalesce(p_interesse, '')), 120), ''),
    nullif(left(trim(coalesce(p_empresa, '')), 120), ''),
    v_email,
    nullif(left(trim(coalesce(p_mensagem, '')), 1500), ''));
  return 'ok';
end;
$$;

revoke execute on function public.registrar_contato_site(text, text, text, text, text, text, text) from public;
grant execute on function public.registrar_contato_site(text, text, text, text, text, text, text) to anon, authenticated;
revoke execute on function public.ve_contatos_site() from public, anon;
grant execute on function public.ve_contatos_site() to authenticated;

-- Conferência: deve aparecer site_envia = true, visitante_ve_lista = false, protegida = true.
select has_function_privilege('anon', 'public.registrar_contato_site(text, text, text, text, text, text, text)', 'execute') as site_envia,
       has_table_privilege('anon', 'public.contatos_site', 'select') as visitante_ve_lista,
       (select relrowsecurity from pg_class where oid = 'public.contatos_site'::regclass) as protegida,
       (select count(*) from public.contatos_site) as contatos;
