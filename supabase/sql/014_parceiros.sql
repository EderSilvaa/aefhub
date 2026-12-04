-- AEF Hub: empresas e parceiros da Rede (RH), começando com as empresas que já estão no site.
-- Depende de 001_membros.sql (eh_admin) e 002_voluntarios.sql (tem_modulo).
-- Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo sem problema: não duplica nem apaga nada.

-- 1. Empresas e parceiros.
create table if not exists public.parceiros (
  id bigint generated always as identity primary key,
  nome text not null unique check (length(trim(nome)) > 0),
  segmento text,
  status text not null default 'ativa' check (status in ('referencia', 'ativa', 'historico')),
  contribuicao text,           -- o que fez pela AEF
  desde integer check (desde between 2000 and 2100),
  contato text,                -- pessoa de contato na empresa
  telefone text,
  email text,
  link text,                   -- site ou Instagram
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.parceiros enable row level security;

-- quem tem o RH vê; RH e Super Admin cadastram e editam
drop policy if exists "RH vê parceiros" on public.parceiros;
create policy "RH vê parceiros" on public.parceiros
  for select to authenticated
  using (public.tem_modulo('rh') or public.eh_admin());

drop policy if exists "RH cuida dos parceiros" on public.parceiros;
create policy "RH cuida dos parceiros" on public.parceiros
  for all to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

-- 2. As empresas do site (aba Parcerias). Só entra quem ainda não está na tabela.
insert into public.parceiros (nome, segmento, status, contribuicao, desde, link)
select v.nome, v.segmento, v.status, v.contribuicao, v.desde, v.link
from (values
  ('Supermercado Econômico', 'Alimentação', 'referencia', 'Patrocinadora master da 2ª edição da Corrida em Foco.', 2026, 'https://www.instagram.com/economicoficial/'),
  ('Prisma OOH', 'Serviços', 'referencia', 'Patrocinadora master da 2ª edição da Corrida em Foco.', 2026, 'https://prismapaineis.com.br/'),
  ('Estrela D''Alva', 'Alimentação', 'referencia', 'Doou toda a água para a 2ª edição da Corrida em Foco.', 2026, 'https://www.instagram.com/bebaestreladalva/'),
  ('Radio Point', 'Rádios comunicadores', 'referencia', null, 2026, 'http://www.radiopointmotorola.com.br/'),
  ('Silnave', 'Navegação fluvial', 'referencia', null, 2026, 'https://www.instagram.com/silnavebr/'),
  ('Puralis', 'Farmácia de manipulação', 'referencia', null, 2026, 'https://www.instagram.com/puralisfarmacia/'),
  ('Arcoar', 'Arquitetura', 'referencia', null, 2026, 'https://www.instagram.com/arcoar.arquitetura/'),
  ('Ester Teti', 'Malharia', 'referencia', null, 2026, null),
  ('Bar Teodoro', 'Bar', 'referencia', null, 2026, 'https://www.instagram.com/obarteodoro/'),
  ('BellaMax', 'Cosméticos', 'referencia', null, 2026, 'https://www.instagram.com/bellamaxdelivery/'),
  ('Alchemy', null, 'referencia', null, 2026, null),
  ('Nara Camisetas', 'Camisetas', 'referencia', null, 2026, null),
  ('Xerfan Advocacia', 'Advocacia', 'historico', null, null, null),
  ('Fella Clothing', null, 'historico', null, null, null),
  ('Centro Ocular', 'Saúde', 'historico', null, null, null),
  ('Flamboyant', null, 'historico', null, null, null),
  ('Track & Field', null, 'historico', null, null, null),
  ('GPX Investimentos', 'Investimentos', 'historico', null, null, null),
  ('Natú Beauty Center', 'Beleza', 'historico', null, null, null),
  ('Cimed', 'Farmacêutica', 'historico', null, null, null),
  ('Eccoa Saúde', 'Saúde', 'historico', null, null, null)
) as v (nome, segmento, status, contribuicao, desde, link)
where not exists (select 1 from public.parceiros p where lower(p.nome) = lower(v.nome));
