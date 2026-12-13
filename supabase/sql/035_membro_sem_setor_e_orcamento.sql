-- AEF Hub: membro sem setor e quem aprova o orçamento. Pode rodar de novo sem problema.

-- 1. Novo perfil "membro": vê todas as abas, sem os poderes especiais de nenhum setor.
alter table public.membros drop constraint if exists membros_perfil_check;
alter table public.membros add constraint membros_perfil_check
  check (perfil in ('super_admin', 'diretoria', 'financeiro', 'rh', 'operacoes', 'marketing', 'juridico', 'membro'));

-- 2. Quem aprova o orçamento (plano de ação) além do Financeiro, marcado pelo RH em Acessos.
alter table public.membros add column if not exists aprova_orcamento boolean not null default false;

create or replace function public.pode_avaliar_plano()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
    where email = lower(auth.jwt() ->> 'email') and ativo
      and (perfil in ('super_admin', 'financeiro') or aprova_orcamento)
  );
$$;
