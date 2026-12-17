-- AEF Hub: chamada da capacitação. Cada pessoa da equipe de uma ação ganha um campo
-- "presença na capacitação", separado da presença no dia da ação.
-- Não apaga nem muda dado nenhum. Pode rodar de novo sem problema.
alter table public.participacoes
  add column if not exists presenca_capacitacao text
  check (presenca_capacitacao in ('presente', 'falta', 'justificada'));

-- Conferência: deve aparecer "presenca_capacitacao".
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'participacoes' and column_name = 'presenca_capacitacao';
