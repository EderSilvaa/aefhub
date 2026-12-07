-- AEF Hub: Acervo ligado ao Google Drive da AEF.
-- Guarda a autorização do Drive (dada uma vez pela conta do Amor em Foco) e a pasta principal do acervo.
-- Só a função "acervo" (com a chave de serviço) lê e grava estas tabelas: nenhum membro acessa direto.
-- Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo sem problema.

-- 1. Conexão com o Drive: uma linha só.
create table if not exists public.acervo_drive (
  id smallint primary key default 1 check (id = 1),
  refresh_token text,
  conta_email text,
  pasta_raiz_id text,
  pasta_raiz_nome text,
  conectado_em timestamptz,
  conectado_por text
);

alter table public.acervo_drive enable row level security;
-- sem políticas de propósito: o token do Drive nunca sai do servidor.

-- 2. Pedidos de conexão em andamento (protegem a volta do Google contra pedidos falsos).
create table if not exists public.acervo_drive_pedidos (
  estado text primary key,
  membro_email text not null,
  criado_em timestamptz not null default now()
);

alter table public.acervo_drive_pedidos enable row level security;
