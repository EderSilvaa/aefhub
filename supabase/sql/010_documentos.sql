-- AEF Hub: Documentos (todos os membros), quem leu cada documento, versões,
-- e o Plano de Ação de cada ação com a aprovação do Financeiro (Regimento, arts. 57 a 64).
-- Depende de 001 a 006. Cole no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema: o que já existe é mantido.

-- 1. Quem cuida dos documentos (apaga, edita qualquer um) e quem vê os restritos.
create or replace function public.gestor_documentos()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo and perfil in ('super_admin', 'juridico')
  );
$$;

create or replace function public.ve_restritos()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo and perfil in ('super_admin', 'diretoria', 'juridico')
  );
$$;

-- 2. Os documentos.
create table if not exists public.documentos (
  id bigint generated always as identity primary key,
  nome text not null check (length(trim(nome)) > 0),
  categoria text not null default 'outros',
  validade date,
  responsavel text,
  vigente boolean not null default true,
  restrito boolean not null default false,       -- só Diretoria, Jurídico e Super Admin leem
  obrigatorio boolean not null default false,    -- leitura obrigatória: cada membro confirma "Li e estou ciente"
  versao_de bigint references public.documentos (id) on delete set null, -- a versão anterior
  origem text not null default 'upload',         -- upload, plano_acao, relatorio_final, ata
  acao_id uuid references public.acoes (id) on delete set null,
  dados jsonb,                                   -- respostas dos modelos (plano, relatório)
  arquivo_path text not null unique,
  tipo text,
  tamanho bigint,
  enviado_por bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  enviado_em timestamptz not null default now(),
  atualizado_por bigint references public.membros (id) on delete set null,
  atualizado_em timestamptz
);

alter table public.documentos drop constraint if exists documentos_categoria_check;
alter table public.documentos add constraint documentos_categoria_check
  check (categoria in ('certidoes', 'estatuto', 'regimentos', 'acoes', 'cnpj', 'contratos', 'declaracoes', 'parcerias', 'outros'));

create index if not exists documentos_acao on public.documentos (acao_id);

-- quem mexeu por último fica registrado sozinho
create or replace function public.documentos_carimbo()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.atualizado_por := public.membro_atual_id();
  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists documentos_carimbo on public.documentos;
create trigger documentos_carimbo before update on public.documentos
  for each row execute function public.documentos_carimbo();

alter table public.documentos enable row level security;

drop policy if exists "Jurídico cuida dos documentos" on public.documentos;
drop policy if exists "membros leem documentos" on public.documentos;
create policy "membros leem documentos" on public.documentos
  for select to authenticated
  using (public.membro_atual_id() is not null and (not restrito or public.ve_restritos()));

drop policy if exists "membros enviam documentos" on public.documentos;
create policy "membros enviam documentos" on public.documentos
  for insert to authenticated
  with check (public.membro_atual_id() is not null and enviado_por = public.membro_atual_id()
              and (not restrito or public.ve_restritos()));

drop policy if exists "quem enviou e o Jurídico editam" on public.documentos;
create policy "quem enviou e o Jurídico editam" on public.documentos
  for update to authenticated
  using (public.gestor_documentos() or enviado_por = public.membro_atual_id())
  with check (public.gestor_documentos() or enviado_por = public.membro_atual_id());

drop policy if exists "Jurídico apaga documentos" on public.documentos;
create policy "Jurídico apaga documentos" on public.documentos
  for delete to authenticated
  using (public.gestor_documentos());

-- 3. Quem leu. Abrir o documento registra a leitura; "Li e estou ciente" confirma.
create table if not exists public.leituras (
  documento_id bigint not null references public.documentos (id) on delete cascade,
  membro_id bigint not null references public.membros (id) on delete cascade default public.membro_atual_id(),
  lido_em timestamptz not null default now(),
  confirmado_em timestamptz,
  primary key (documento_id, membro_id)
);

alter table public.leituras enable row level security;

drop policy if exists "membros veem quem leu" on public.leituras;
create policy "membros veem quem leu" on public.leituras
  for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));

drop policy if exists "cada um registra a própria leitura" on public.leituras;
create policy "cada um registra a própria leitura" on public.leituras
  for insert to authenticated
  with check (membro_id = public.membro_atual_id() and exists (select 1 from public.documentos d where d.id = documento_id));

drop policy if exists "cada um confirma a própria leitura" on public.leituras;
create policy "cada um confirma a própria leitura" on public.leituras
  for update to authenticated
  using (membro_id = public.membro_atual_id())
  with check (membro_id = public.membro_atual_id());

-- 4. A pasta dos arquivos: privada; os links abertos pelo app expiram em 1 hora.
insert into storage.buckets (id, name, public)
values ('juridico', 'juridico', false)
on conflict (id) do nothing;

drop policy if exists "Jurídico vê arquivos" on storage.objects;
drop policy if exists "membros veem arquivos" on storage.objects;
create policy "membros veem arquivos" on storage.objects
  for select to authenticated
  using (bucket_id = 'juridico' and exists (select 1 from public.documentos d where d.arquivo_path = name));

drop policy if exists "Jurídico envia arquivos" on storage.objects;
drop policy if exists "membros enviam arquivos" on storage.objects;
create policy "membros enviam arquivos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'juridico' and public.membro_atual_id() is not null);

drop policy if exists "Jurídico apaga arquivos" on storage.objects;
create policy "Jurídico apaga arquivos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'juridico' and (public.gestor_documentos() or owner = auth.uid()));

-- 5. Plano de Ação na própria ação (art. 58) e o parecer do Financeiro (art. 59).
alter table public.acoes
  add column if not exists plano jsonb,
  add column if not exists plano_status text not null default 'rascunho',
  add column if not exists plano_parecer text,
  add column if not exists plano_enviado_em timestamptz,
  add column if not exists plano_avaliado_por bigint references public.membros (id) on delete set null,
  add column if not exists plano_avaliado_em timestamptz;

alter table public.acoes drop constraint if exists acoes_plano_status_check;
alter table public.acoes add constraint acoes_plano_status_check
  check (plano_status in ('rascunho', 'enviado', 'aprovado', 'aprovado_ajustes', 'nao_recomendado'));

-- só o Financeiro dá o parecer: Operações não consegue marcar o próprio plano como aprovado
create or replace function public.guarda_parecer_plano()
returns trigger
language plpgsql
as $$
begin
  if new.plano_status in ('aprovado', 'aprovado_ajustes', 'nao_recomendado')
     and new.plano_status is distinct from old.plano_status
     and coalesce(current_setting('aef.avaliando_plano', true), '') <> '1' then
    raise exception 'Só o Financeiro dá o parecer do Plano de Ação.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists guarda_parecer_plano on public.acoes;
create trigger guarda_parecer_plano before update on public.acoes
  for each row execute function public.guarda_parecer_plano();

create or replace function public.pode_avaliar_plano()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo and perfil in ('super_admin', 'financeiro')
  );
$$;

create or replace function public.avaliar_plano(p_acao uuid, p_status text, p_parecer text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.pode_avaliar_plano() then
    raise exception 'Só o Financeiro dá o parecer do Plano de Ação.' using errcode = 'P0001';
  end if;
  if p_status not in ('aprovado', 'aprovado_ajustes', 'nao_recomendado') then
    raise exception 'Parecer inválido.' using errcode = 'P0001';
  end if;
  if p_status <> 'aprovado' and length(trim(coalesce(p_parecer, ''))) < 5 then
    raise exception 'Escreva os ajustes ou o motivo.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.acoes where id = p_acao and plano_status = 'enviado') then
    raise exception 'Este plano não está aguardando parecer.' using errcode = 'P0001';
  end if;
  perform set_config('aef.avaliando_plano', '1', true);
  update public.acoes
     set plano_status = p_status, plano_parecer = nullif(trim(p_parecer), ''),
         plano_avaliado_por = public.membro_atual_id(), plano_avaliado_em = now()
   where id = p_acao;
end;
$$;

revoke all on function public.avaliar_plano(uuid, text, text) from anon, public;
grant execute on function public.avaliar_plano(uuid, text, text) to authenticated;
