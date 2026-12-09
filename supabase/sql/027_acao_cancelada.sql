-- AEF Hub: ação que não aconteceu. Antes do dia, no lugar de "Finalizar", quem coordena
-- (ou Operações, se não houver coordenação) cancela a ação e explica o que houve.
-- A ação fica no histórico como "cancelada", com o motivo, e não entra em frequência nem relatórios.
-- Depende de 004_operacoes.sql e 006_feedback_ocorrencias.sql. Pode rodar de novo sem problema.

-- 1. Novo status e onde guardar o motivo.
alter table public.acoes drop constraint if exists acoes_status_check;
alter table public.acoes add constraint acoes_status_check
  check (status in ('planejamento', 'em andamento', 'concluída', 'cancelada'));

alter table public.acoes add column if not exists cancelada_motivo text;
alter table public.acoes add column if not exists cancelada_em timestamptz;
alter table public.acoes add column if not exists cancelada_por bigint references public.membros (id) on delete set null;

-- 2. Cancelar: só ações abertas, com motivo de pelo menos 10 letras.
create or replace function public.cancelar_acao(p_acao uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_status text;
  v_eu bigint := public.membro_atual_id();
begin
  if not public.pode_operar() then
    raise exception 'Só Operações pode cancelar uma ação.' using errcode = '42501';
  end if;
  select status into v_status from public.acoes where id = p_acao for update;
  if v_status is null then
    raise exception 'Ação não encontrada.' using errcode = 'P0001';
  end if;
  if v_status in ('concluída', 'cancelada') then
    raise exception 'Esta ação já foi encerrada.' using errcode = 'P0001';
  end if;
  -- com coordenação definida, só ela (ou o Super Admin) cancela, como no finalizar
  if exists (select 1 from public.participacoes where acao_id = p_acao and coordena)
     and not exists (select 1 from public.participacoes where acao_id = p_acao and coordena and membro_id = v_eu)
     and not public.eh_super_admin() then
    raise exception 'Só quem coordena a ação pode cancelar.' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'Explique em uma frase o que houve.' using errcode = 'P0001';
  end if;
  update public.acoes
     set status = 'cancelada', cancelada_motivo = trim(p_motivo), cancelada_em = now(), cancelada_por = v_eu
   where id = p_acao;
end;
$$;

revoke all on function public.cancelar_acao(uuid, text) from public, anon;
grant execute on function public.cancelar_acao(uuid, text) to authenticated;

-- 3. Reabrir (Super Admin) também desfaz um cancelamento.
create or replace function public.reabrir_acao(p_acao uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.eh_super_admin() then
    raise exception 'Só o Super Admin reabre ações encerradas.' using errcode = '42501';
  end if;
  update public.acoes
     set status = case when data <= current_date then 'em andamento' else 'planejamento' end,
         finalizada_em = null, finalizada_por = null,
         cancelada_motivo = null, cancelada_em = null, cancelada_por = null
   where id = p_acao;
end;
$$;

-- 4. Ação cancelada fica fechada como a concluída: Operações não edita nem escala gente.
drop policy if exists "Operações cria ações" on public.acoes;
create policy "Operações cria ações" on public.acoes
  for insert to authenticated
  with check (public.pode_operar() and status not in ('concluída', 'cancelada'));

drop policy if exists "Operações edita ações abertas" on public.acoes;
create policy "Operações edita ações abertas" on public.acoes
  for update to authenticated
  using (public.pode_operar() and status not in ('concluída', 'cancelada'))
  with check (public.pode_operar() and status not in ('concluída', 'cancelada'));

drop policy if exists "Operações escala gente em ações abertas" on public.participacoes;
create policy "Operações escala gente em ações abertas" on public.participacoes
  for all to authenticated
  using (public.pode_operar() and exists (select 1 from public.acoes a where a.id = acao_id and a.status not in ('concluída', 'cancelada')))
  with check (public.pode_operar() and exists (select 1 from public.acoes a where a.id = acao_id and a.status not in ('concluída', 'cancelada')));

-- 5. Uma ação cancelada não pode ser finalizada (só reaberta pelo Super Admin antes).
create or replace function public.acao_cancelada_nao_finaliza()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'cancelada' and new.status = 'concluída' then
    raise exception 'Esta ação foi cancelada. Reabra antes de finalizar.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists acao_cancelada_nao_finaliza on public.acoes;
create trigger acao_cancelada_nao_finaliza before update of status on public.acoes
  for each row execute function public.acao_cancelada_nao_finaliza();
