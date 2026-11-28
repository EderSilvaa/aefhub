-- AEF Hub: reconhecimento dos voluntários (apoios fora das ações e a fila do cuidador no RH).
-- Depende de 002_voluntarios.sql e 004_operacoes.sql. Cole no Supabase: SQL Editor > New query > Run.
-- Os selos de ação saem das presenças que já existem; aqui ficam só os apoios e o que o RH já fez.
-- Pode rodar de novo sem problema: o que já existe é mantido.

-- 1. WhatsApp do próprio voluntário, só os números com DDD (o campo antigo é o contato de emergência).
alter table public.voluntarios add column if not exists whatsapp text;

-- 2. Apoios: quem ajuda sem ir à ação (doação, carona, preparo, arte, ajuda profissional...).
create table if not exists public.apoios (
  id bigint generated always as identity primary key,
  voluntario_id uuid not null references public.voluntarios (id) on delete cascade,
  tipo text not null check (tipo in ('doacao', 'transporte', 'preparo', 'comunicacao', 'profissional', 'outro')),
  descricao text,
  data date not null default current_date,
  autor_id bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  criado_em timestamptz not null default now()
);

create index if not exists apoios_voluntario on public.apoios (voluntario_id);

alter table public.apoios enable row level security;

drop policy if exists "RH vê e registra apoios" on public.apoios;
create policy "RH vê e registra apoios" on public.apoios
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

-- 3. Reconhecimentos feitos: um por voluntário e marco, para ninguém receber duas vezes.
-- marco: acao_1, acao_10, acao_20, apoio_1, apoio_5, apoio_10 (o app define os números).
create table if not exists public.reconhecimentos (
  id bigint generated always as identity primary key,
  voluntario_id uuid not null references public.voluntarios (id) on delete cascade,
  marco text not null check (marco ~ '^(acao|apoio)_[0-9]+$'),
  entrega text not null check (entrega in ('mensagem', 'certificado', 'brinde', 'camiseta', 'outro')),
  observacao text,
  feito_por bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  feito_em timestamptz not null default now(),
  unique (voluntario_id, marco)
);

alter table public.reconhecimentos enable row level security;

drop policy if exists "RH vê e registra reconhecimentos" on public.reconhecimentos;
create policy "RH vê e registra reconhecimentos" on public.reconhecimentos
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());
