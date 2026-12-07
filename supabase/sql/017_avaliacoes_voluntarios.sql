-- AEF Hub: avaliação de cada voluntário pelos organizadores, depois da ação.
-- Sete critérios de 1 a 5 (pode deixar em branco o que não observou) e uma observação.
-- Depende de 006_feedback_ocorrencias.sql. Cole no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema.

create table if not exists public.avaliacoes_voluntario (
  id bigint generated always as identity primary key,
  acao_id uuid not null references public.acoes (id) on delete cascade,
  voluntario_id uuid not null references public.voluntarios (id) on delete cascade,
  autor_id bigint not null references public.membros (id) on delete cascade default public.membro_atual_id(),
  pontualidade smallint check (pontualidade between 1 and 5),
  comprometimento smallint check (comprometimento between 1 and 5),
  trabalho_equipe smallint check (trabalho_equipe between 1 and 5),
  comunicacao smallint check (comunicacao between 1 and 5),
  postura smallint check (postura between 1 and 5),
  orientacoes smallint check (orientacoes between 1 and 5),
  proatividade smallint check (proatividade between 1 and 5),
  observacao text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (acao_id, voluntario_id, autor_id),
  constraint avaliacao_com_nota check (coalesce(pontualidade, comprometimento, trabalho_equipe, comunicacao, postura, orientacoes, proatividade) is not null)
);

alter table public.avaliacoes_voluntario enable row level security;

-- RH e Super Admin veem todas; cada organizador vê as que ele mesmo fez.
drop policy if exists "RH e autor leem avaliações" on public.avaliacoes_voluntario;
create policy "RH e autor leem avaliações" on public.avaliacoes_voluntario
  for select to authenticated
  using (public.eh_admin() or public.tem_modulo('rh') or autor_id = public.membro_atual_id());

-- Quem organizou avalia os voluntários da própria ação, nos 7 dias depois de finalizada.
drop policy if exists "organizador avalia" on public.avaliacoes_voluntario;
create policy "organizador avalia" on public.avaliacoes_voluntario
  for insert to authenticated
  with check (
    autor_id = public.membro_atual_id() and public.janela_feedback(acao_id)
    and exists (select 1 from public.participacoes p where p.acao_id = avaliacoes_voluntario.acao_id and p.voluntario_id = avaliacoes_voluntario.voluntario_id)
  );

drop policy if exists "organizador corrige a própria avaliação" on public.avaliacoes_voluntario;
create policy "organizador corrige a própria avaliação" on public.avaliacoes_voluntario
  for update to authenticated
  using (autor_id = public.membro_atual_id() and public.janela_feedback(acao_id))
  with check (autor_id = public.membro_atual_id() and public.janela_feedback(acao_id));
