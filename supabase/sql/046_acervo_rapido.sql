-- AEF Hub: Acervo mais rápido e arrumado.
-- Só acrescenta duas tabelas. Não apaga nem muda nenhum dado, e não toca nas fotos do Drive.
-- Só a função "acervo" (no servidor) lê e grava estas tabelas: nenhum membro acessa direto.
-- Pode rodar de novo sem problema.

-- 1. O índice das pastas (nomes, quantidades, datas e capas), para a lista abrir na hora.
--    Pode ser apagado a qualquer momento: a função monta outro a partir do Drive.
create table if not exists public.acervo_cache (
  chave text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.acervo_cache enable row level security;
revoke all on public.acervo_cache from anon, authenticated;

-- 2. A arrumação feita no Hub: nome, capa, data, tipo e pastas escondidas. O Drive continua como está.
create table if not exists public.acervo_pastas (
  pasta_id text primary key,
  nome text check (char_length(nome) between 2 and 120),
  capa_id text,
  data date,
  tipo text,
  oculta boolean not null default false,
  mudou_em timestamptz not null default now(),
  mudou_por text
);
alter table public.acervo_pastas enable row level security;
revoke all on public.acervo_pastas from anon, authenticated;
-- sem políticas de propósito, como no 019: quem confere a permissão é a função "acervo".

-- Conferência: 2 tabelas, e nenhum membro lê direto.
select (select count(*) from pg_tables where schemaname = 'public' and tablename in ('acervo_cache', 'acervo_pastas')) as tabelas,
       has_table_privilege('authenticated', 'public.acervo_cache', 'select') as membro_le_indice,
       has_table_privilege('authenticated', 'public.acervo_pastas', 'select') as membro_le_arrumacao;
