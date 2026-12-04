-- AEF Hub: ocorrências sobre a ação em geral (acidente, algo que deu errado), não só sobre um voluntário.
-- Tudo o que a coordenação registra ao finalizar vai para o painel de Ocorrências do RH, que é confidencial.
-- Depende de 006_feedback_ocorrencias.sql.
-- Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo sem problema.

-- 1. Uma ocorrência pode ser sobre a ação, sem voluntário; mas precisa ser sobre alguém ou sobre uma ação.
alter table public.ocorrencias alter column voluntario_id drop not null;

alter table public.ocorrencias drop constraint if exists ocorrencias_sobre_alguem;
alter table public.ocorrencias add constraint ocorrencias_sobre_alguem
  check (voluntario_id is not null or acao_id is not null);

-- 2. Novo tipo: problema ou acidente. Destaque continua sendo só sobre uma pessoa.
alter table public.ocorrencias drop constraint if exists ocorrencias_tipo_check;
alter table public.ocorrencias add constraint ocorrencias_tipo_check
  check (tipo in ('atraso', 'comportamento', 'saiu_antes', 'problema', 'outro', 'destaque'));

alter table public.ocorrencias drop constraint if exists ocorrencias_destaque_com_pessoa;
alter table public.ocorrencias add constraint ocorrencias_destaque_com_pessoa
  check (tipo <> 'destaque' or voluntario_id is not null);

-- 3. Quem organizou registra sobre voluntários da própria ação ou sobre a ação em geral, nos 7 dias.
drop policy if exists "RH e organizadores registram" on public.ocorrencias;
create policy "RH e organizadores registram" on public.ocorrencias
  for insert to authenticated
  with check (
    autor_id = public.membro_atual_id() and (
      public.eh_admin()
      or (acao_id is not null and public.janela_feedback(acao_id)
          and (voluntario_id is null
               or exists (select 1 from public.voluntarios_da_acao(acao_id) v where v.id = voluntario_id)))
    )
  );
