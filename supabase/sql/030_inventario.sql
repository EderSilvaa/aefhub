-- AEF Hub: o Inventário sai do aparelho e vai para o Supabase.
-- Antes cada celular guardava a sua própria lista. Agora todo mundo de Operações vê e mexe na mesma.
-- Cada item (garrafa, mesa, lote de doação…) é uma linha; o item inteiro, com o histórico, fica em "dados".
-- Quem vê e mexe: quem tem o módulo Operações e o Super Admin (pode_operar).

create table if not exists public.inventario_itens (
  id text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid()
);

alter table public.inventario_itens enable row level security;

drop policy if exists "Operações vê o inventário" on public.inventario_itens;
create policy "Operações vê o inventário" on public.inventario_itens
  for select to authenticated
  using (public.pode_operar());

drop policy if exists "Operações mexe no inventário" on public.inventario_itens;
create policy "Operações mexe no inventário" on public.inventario_itens
  for all to authenticated
  using (public.pode_operar())
  with check (public.pode_operar());

-- guarda quem mexeu por último e quando
create or replace function public.inventario_carimbo()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;

drop trigger if exists inventario_carimbo on public.inventario_itens;
create trigger inventario_carimbo
  before insert or update on public.inventario_itens
  for each row execute function public.inventario_carimbo();
