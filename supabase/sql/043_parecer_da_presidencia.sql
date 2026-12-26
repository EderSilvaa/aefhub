-- AEF Hub: ninguém dá parecer no próprio Plano de Ação.
-- 1. Quem é responsável pela ação (a coordenação) não dá o parecer do plano dela, seja quem for.
-- 2. Se alguém do Financeiro (ou marcado como "Aprova o orçamento") é responsável pela ação,
--    o parecer é da Presidência: presidente ou vice. Nos outros casos continua com o Financeiro.
-- Presidente e vice são reconhecidos pelo cargo em RH > Acessos ("Presidente", "Vice-presidente").
-- Só RH e Super Admin mudam o cargo. Não apaga nem muda dados. Pode rodar de novo. Rode ANTES de publicar a tela.

create or replace function public.eh_presidencia(p_membro bigint)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.membros
     where id = p_membro and ativo and cargo ~* '\mpresident[ea]\M' and cargo !~* '\mex\M'
  );
$$;

-- Os responsáveis: a coordenação marcada na equipe ou, sem ela, o responsável da ação (como na tela).
create or replace function public.responsaveis_da_acao(p_acao uuid)
returns setof bigint
language sql stable security definer set search_path = public
as $$
  select p.membro_id from public.participacoes p
   where p.acao_id = p_acao and p.coordena and p.membro_id is not null
  union
  select a.responsavel_id from public.acoes a
   where a.id = p_acao and a.responsavel_id is not null
     and not exists (select 1 from public.participacoes p where p.acao_id = p_acao and p.coordena and p.membro_id is not null);
$$;

create or replace function public.parecer_da_presidencia(p_acao uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.responsaveis_da_acao(p_acao) r join public.membros m on m.id = r
     where (m.perfil = 'financeiro' or m.aprova_orcamento) and not public.eh_presidencia(m.id)
  );
$$;

create or replace function public.pode_dar_parecer(p_acao uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.membro_atual_id() is not null
     and not exists (select 1 from public.responsaveis_da_acao(p_acao) r where r = public.membro_atual_id())
     and case when public.parecer_da_presidencia(p_acao) then public.eh_presidencia(public.membro_atual_id())
              else public.pode_avaliar_plano() end;
$$;

-- Para a tela: de quem é o parecer de cada ação aberta, e se quem está logado pode dar.
create or replace function public.pareceres_dos_planos()
returns table (acao_id uuid, da_presidencia boolean, posso boolean)
language sql stable security definer set search_path = public
as $$
  select a.id, public.parecer_da_presidencia(a.id), public.pode_dar_parecer(a.id)
    from public.acoes a
   where public.membro_atual_id() is not null and a.status not in ('concluída', 'cancelada');
$$;

create or replace function public.avaliar_plano(p_acao uuid, p_status text, p_parecer text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.responsaveis_da_acao(p_acao) r where r = public.membro_atual_id()) then
    raise exception 'Você é responsável por esta ação, então outra pessoa dá o parecer.' using errcode = 'P0001';
  end if;
  if not public.pode_dar_parecer(p_acao) then
    if public.parecer_da_presidencia(p_acao) then
      raise exception 'O Financeiro é responsável por esta ação: quem dá o parecer é o presidente ou o vice.' using errcode = 'P0001';
    end if;
    raise exception 'Só o Financeiro dá o parecer do Plano de Ação.' using errcode = 'P0001';
  end if;
  if p_status is null or p_status not in ('aprovado', 'aprovado_ajustes', 'nao_recomendado') then
    raise exception 'Parecer inválido.' using errcode = 'P0001';
  end if;
  if p_status <> 'aprovado' and length(trim(coalesce(p_parecer, ''))) < 5 then
    raise exception 'Escreva os ajustes ou o motivo.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.acoes where id = p_acao and plano_status = 'enviado') then
    raise exception 'Este plano não está aguardando parecer.' using errcode = 'P0001';
  end if;
  perform set_config('aef.avaliando_plano', '1', true);
  update public.acoes
     set plano_status = p_status, plano_parecer = nullif(trim(p_parecer), ''),
         plano_avaliado_por = public.membro_atual_id(), plano_avaliado_em = now()
   where id = p_acao;
end;
$$;

-- Nada disso fica aberto sem login; as funções de apoio só o próprio banco usa.
revoke execute on function public.eh_presidencia(bigint) from public, anon, authenticated;
revoke execute on function public.responsaveis_da_acao(uuid) from public, anon, authenticated;
revoke execute on function public.parecer_da_presidencia(uuid) from public, anon, authenticated;
revoke execute on function public.pode_dar_parecer(uuid) from public, anon, authenticated;
revoke execute on function public.pareceres_dos_planos() from public, anon;
revoke execute on function public.avaliar_plano(uuid, text, text) from public, anon;
grant execute on function public.pareceres_dos_planos() to authenticated;
grant execute on function public.avaliar_plano(uuid, text, text) to authenticated;

-- Conferência (só números): precisa ter pelo menos 1 presidente e 1 vice.
select count(*) filter (where cargo !~* '\mvice\M') as presidentes,
       count(*) filter (where cargo ~* '\mvice\M') as vices,
       (select count(*) from public.acoes a where a.plano_status = 'enviado' and a.status not in ('concluída', 'cancelada')) as planos_esperando,
       (select count(*) from public.acoes a where a.plano_status = 'enviado' and a.status not in ('concluída', 'cancelada')
           and public.parecer_da_presidencia(a.id)) as desses_com_a_presidencia
  from public.membros where public.eh_presidencia(id);
