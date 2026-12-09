-- AEF Hub: votações. Qualquer membro abre uma votação; quem abre escolhe quem vota
-- (todos os membros ou só a Diretoria), a regra (maioria dos votos ou maioria absoluta) e o prazo.
-- Quem pode votar fica gravado na hora em que a votação abre.
-- Depende de 001_membros.sql e 004_operacoes.sql. Pode rodar de novo sem problema.

-- 1. As votações.
create table if not exists public.votacoes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) between 3 and 140),
  descricao text check (length(descricao) <= 2000),
  publico text not null check (publico in ('todos', 'diretoria')),
  regra text not null check (regra in ('simples', 'absoluta')),
  eleitores bigint[] not null,
  encerra_em timestamptz not null,
  criada_por bigint references public.membros (id) on delete set null default public.membro_atual_id(),
  criada_em timestamptz not null default now(),
  encerrada_em timestamptz,
  ata_arquivada boolean not null default false
);

-- 2. Os votos: um por pessoa em cada votação (dá para trocar enquanto estiver aberta).
create table if not exists public.votos (
  votacao_id uuid not null references public.votacoes (id) on delete cascade,
  membro_id bigint not null references public.membros (id) on delete cascade,
  voto text not null check (voto in ('sim', 'nao', 'abster')),
  votado_em timestamptz not null default now(),
  primary key (votacao_id, membro_id)
);

alter table public.votacoes enable row level security;
alter table public.votos enable row level security;

-- Todo membro ativo vê as votações e os votos (o voto é aberto, como numa ata).
drop policy if exists "membros veem votações" on public.votacoes;
create policy "membros veem votações" on public.votacoes
  for select to authenticated
  using (public.membro_atual_id() is not null);

drop policy if exists "membros veem votos" on public.votos;
create policy "membros veem votos" on public.votos
  for select to authenticated
  using (public.membro_atual_id() is not null);

-- Ninguém grava direto: só pelas funções abaixo.

-- 3. Abrir uma votação.
create or replace function public.abrir_votacao(
  p_titulo text, p_descricao text, p_publico text, p_regra text, p_dias integer
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_eu bigint := public.membro_atual_id();
  v_eleitores bigint[];
  v_id uuid;
begin
  if v_eu is null then
    raise exception 'Só membros do Hub abrem votações.' using errcode = '42501';
  end if;
  if p_dias is null or p_dias < 1 or p_dias > 30 then
    raise exception 'O prazo vai de 1 a 30 dias.' using errcode = '22023';
  end if;
  select array_agg(id order by nome) into v_eleitores
  from public.membros
  where ativo and (p_publico = 'todos' or perfil in ('diretoria', 'super_admin'));
  if coalesce(array_length(v_eleitores, 1), 0) = 0 then
    raise exception 'Não há membros para votar.' using errcode = '22023';
  end if;
  insert into public.votacoes (titulo, descricao, publico, regra, eleitores, encerra_em, criada_por)
  values (trim(p_titulo), nullif(trim(p_descricao), ''), p_publico, p_regra, v_eleitores, now() + make_interval(days => p_dias), v_eu)
  returning id into v_id;
  return v_id;
end;
$$;

-- 4. Votar (ou trocar o voto) enquanto a votação estiver aberta.
create or replace function public.votar(p_votacao uuid, p_voto text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_eu bigint := public.membro_atual_id();
  v public.votacoes;
begin
  select * into v from public.votacoes where id = p_votacao;
  if not found then
    raise exception 'Votação não encontrada.' using errcode = 'P0002';
  end if;
  if v_eu is null or not (v_eu = any (v.eleitores)) then
    raise exception 'Você não está entre quem vota nesta votação.' using errcode = '42501';
  end if;
  if v.encerrada_em is not null or v.encerra_em <= now() then
    raise exception 'Esta votação já foi encerrada.' using errcode = '22023';
  end if;
  insert into public.votos (votacao_id, membro_id, voto) values (p_votacao, v_eu, p_voto)
  on conflict (votacao_id, membro_id) do update set voto = excluded.voto, votado_em = now();
end;
$$;

-- 5. Encerrar antes do prazo: quem abriu ou o Super Admin.
create or replace function public.encerrar_votacao(p_votacao uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.votacoes set encerrada_em = now()
  where id = p_votacao and encerrada_em is null and encerra_em > now()
    and (criada_por = public.membro_atual_id() or public.eh_super_admin());
  if not found then
    raise exception 'Só quem abriu a votação (ou o Super Admin) pode encerrar antes do prazo.' using errcode = '42501';
  end if;
end;
$$;

-- 6. Marca que a ata já foi para Documentos (o botão some para todo mundo).
create or replace function public.marcar_ata_votacao(p_votacao uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.votacoes set ata_arquivada = true
  where id = p_votacao and public.membro_atual_id() is not null
    and (encerrada_em is not null or encerra_em <= now());
$$;

revoke execute on function public.abrir_votacao(text, text, text, text, integer) from public, anon;
revoke execute on function public.votar(uuid, text) from public, anon;
revoke execute on function public.encerrar_votacao(uuid) from public, anon;
revoke execute on function public.marcar_ata_votacao(uuid) from public, anon;
grant execute on function public.abrir_votacao(text, text, text, text, integer) to authenticated;
grant execute on function public.votar(uuid, text) to authenticated;
grant execute on function public.encerrar_votacao(uuid) to authenticated;
grant execute on function public.marcar_ata_votacao(uuid) to authenticated;
