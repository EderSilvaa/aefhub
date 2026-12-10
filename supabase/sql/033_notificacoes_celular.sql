-- AEF Hub: notificações no celular (chegam mesmo com o Hub fechado).
-- Avisa: aviso novo no mural, votação aberta, quem foi colocado numa postagem e o lembrete da postagem
-- (às 8h, um dia antes e no dia). Quem envia é a função "notificar" do Supabase.
-- Depende de 011, 021, 023 e 031. Pode rodar de novo sem problema.

-- 1. Os celulares de cada membro que ligaram as notificações.
create table if not exists public.push_inscricoes (
  id bigint generated always as identity primary key,
  membro_id bigint not null default public.membro_atual_id() references public.membros (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  aparelho text,
  criado_em timestamptz not null default now()
);
create index if not exists push_inscricoes_membro on public.push_inscricoes (membro_id);

alter table public.push_inscricoes enable row level security;
drop policy if exists "cada um vê os próprios celulares" on public.push_inscricoes;
create policy "cada um vê os próprios celulares" on public.push_inscricoes
  for select to authenticated using (membro_id = public.membro_atual_id());
drop policy if exists "cada um liga o próprio celular" on public.push_inscricoes;
create policy "cada um liga o próprio celular" on public.push_inscricoes
  for insert to authenticated with check (membro_id = public.membro_atual_id());
drop policy if exists "cada um atualiza o próprio celular" on public.push_inscricoes;
create policy "cada um atualiza o próprio celular" on public.push_inscricoes
  for update to authenticated using (membro_id = public.membro_atual_id()) with check (membro_id = public.membro_atual_id());
drop policy if exists "cada um desliga o próprio celular" on public.push_inscricoes;
create policy "cada um desliga o próprio celular" on public.push_inscricoes
  for delete to authenticated using (membro_id = public.membro_atual_id());

-- 2. O que já foi avisado, para ninguém receber a mesma notificação duas vezes. Só a função usa.
create table if not exists public.push_enviados (
  chave text primary key,
  enviado_em timestamptz not null default now()
);
alter table public.push_enviados enable row level security;

-- 3. Chamar a função "notificar" de dentro do banco.
create extension if not exists pg_net with schema extensions;

create or replace function public.chamar_notificar(corpo jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform net.http_post(
    url := 'https://dddvylnxgqicfylxndpz.supabase.co/functions/v1/notificar',
    body := corpo,
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
exception when others then
  null; -- uma notificação que falha nunca impede salvar o aviso, a votação ou a postagem
end;
$$;
revoke all on function public.chamar_notificar(jsonb) from anon, authenticated, public;

create or replace function public.notificar_aviso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.chamar_notificar(jsonb_build_object('tipo', 'aviso', 'id', new.id));
  return new;
end; $$;
drop trigger if exists notificar_aviso on public.avisos;
create trigger notificar_aviso after insert on public.avisos
  for each row execute function public.notificar_aviso();

create or replace function public.notificar_votacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.chamar_notificar(jsonb_build_object('tipo', 'votacao', 'id', new.id));
  return new;
end; $$;
drop trigger if exists notificar_votacao on public.votacoes;
create trigger notificar_votacao after insert on public.votacoes
  for each row execute function public.notificar_votacao();

create or replace function public.notificar_postagem() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.responsavel_id is not null and (tg_op = 'INSERT' or new.responsavel_id is distinct from old.responsavel_id) then
    perform public.chamar_notificar(jsonb_build_object('tipo', 'postagem', 'id', new.id));
  end if;
  return new;
end; $$;
drop trigger if exists notificar_postagem on public.marketing_posts;
create trigger notificar_postagem after insert or update of responsavel_id on public.marketing_posts
  for each row execute function public.notificar_postagem();

-- 4. Lembrete das postagens todo dia às 8h de Belém (11h UTC).
create extension if not exists pg_cron;
do $$
begin
  perform cron.unschedule('aef-lembretes-postagens') where exists (select 1 from cron.job where jobname = 'aef-lembretes-postagens');
  perform cron.schedule('aef-lembretes-postagens', '0 11 * * *', $cron$select public.chamar_notificar('{"tipo": "lembretes"}'::jsonb)$cron$);
end $$;
