-- AEF Hub: fixar um documento no topo da lista de Documentos, para todos.
-- Quem fixa: Super Admin, Diretoria e Jurídico. Quando sai uma nova versão, ela continua fixada.
-- Depende de 010_documentos.sql. Pode rodar de novo sem problema.

-- 1. Quando foi fixado (vazio = não fixado). O mais recente fica em cima.
alter table public.documentos add column if not exists fixado_em timestamptz;

-- 2. Quem pode fixar.
create or replace function public.pode_fixar_documentos()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo and perfil in ('super_admin', 'diretoria', 'juridico')
  );
$$;

-- 3. Só quem pode fixar muda o fixado. A exceção é a nova versão de um documento fixado:
--    a nova entra fixada e a antiga sai, mesmo quando quem envia é quem enviou o documento.
create or replace function public.documentos_fixado()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if public.pode_fixar_documentos() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.fixado_em is not null and not exists (
      select 1 from public.documentos d where d.id = new.versao_de and d.fixado_em is not null
    ) then
      new.fixado_em := null;
    end if;
  elsif new.fixado_em is distinct from old.fixado_em
    and not (new.fixado_em is null and new.vigente = false) then
    raise exception 'Só a Diretoria e o Jurídico fixam documentos.';
  end if;
  return new;
end;
$$;

drop trigger if exists documentos_fixado on public.documentos;
create trigger documentos_fixado before insert or update on public.documentos
  for each row execute function public.documentos_fixado();

-- 4. Fixar e desafixar pelo Hub (a Diretoria não edita documentos dos outros, mas pode fixar).
create or replace function public.fixar_documento(doc_id bigint, fixar boolean)
returns timestamptz
language plpgsql security definer set search_path = public
as $$
declare
  quando timestamptz := case when fixar then now() else null end;
begin
  if not public.pode_fixar_documentos() then
    raise exception 'Só a Diretoria e o Jurídico fixam documentos.';
  end if;
  update public.documentos set fixado_em = quando where id = doc_id;
  if not found then
    raise exception 'Documento não encontrado.';
  end if;
  return quando;
end;
$$;

revoke all on function public.fixar_documento(bigint, boolean) from anon, public;
grant execute on function public.fixar_documento(bigint, boolean) to authenticated;
