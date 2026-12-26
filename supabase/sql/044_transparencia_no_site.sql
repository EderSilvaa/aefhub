-- AEF Hub: publicar o Relatório Final na aba Transparência do site (amoremfoco.org).
-- Não apaga nem muda nada do que já existe: cria uma tabela nova, só com a versão pública.
-- O site nunca lê os documentos internos. Ele só recebe o que a Diretoria, o Jurídico ou o
-- Super Admin publicaram: sem nomes da equipe, sem faltas, sem comprovantes e sem ocorrências.
-- Depende de 004 e 010. Cole no Supabase: SQL Editor > New query > Run. Pode rodar de novo.

create table if not exists public.publicacoes_site (
  acao_id uuid primary key references public.acoes (id) on delete cascade,
  documento_id bigint not null references public.documentos (id) on delete cascade, -- apagou o documento, sai do site
  titulo text not null,
  data date not null,
  conteudo jsonb not null,
  publicado_por bigint references public.membros (id) on delete set null,
  publicado_em timestamptz not null default now()
);

alter table public.publicacoes_site enable row level security;

-- Membros veem o que está no site. Ninguém grava direto: só pelas funções abaixo.
drop policy if exists "membros veem as publicações" on public.publicacoes_site;
create policy "membros veem as publicações" on public.publicacoes_site
  for select to authenticated using (public.membro_atual_id() is not null);
revoke all on public.publicacoes_site from anon, authenticated;
grant select on public.publicacoes_site to authenticated;

-- Publica (ou atualiza) o relatório de uma ação. Só guarda os campos desta lista, o resto é ignorado.
create or replace function public.publicar_no_site(p_documento bigint, p_conteudo jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  a record;
  c jsonb := coalesce(p_conteudo, '{}'::jsonb);
  itens jsonb;
  publico jsonb;
begin
  if not public.ve_restritos() then
    raise exception 'Só a Diretoria, o Jurídico e o Super Admin publicam no site.' using errcode = 'P0001';
  end if;
  select ac.id, ac.nome, ac.data into a
    from public.documentos d join public.acoes ac on ac.id = d.acao_id
   where d.id = p_documento and d.origem = 'relatorio_final' and d.vigente and not d.restrito and ac.status = 'concluída';
  if not found then
    raise exception 'Só dá para publicar o Relatório Final vigente de uma ação finalizada.' using errcode = 'P0001';
  end if;

  select jsonb_agg(jsonb_build_object('item', left(trim(s ->> 'item'), 80), 'qtd', left(trim(coalesce(s ->> 'qtd', '')), 30)))
    into itens
    from (select s from jsonb_array_elements(case when jsonb_typeof(c -> 'servido') = 'array' then c -> 'servido' else '[]'::jsonb end) s limit 30) x
   where length(trim(coalesce(s ->> 'item', ''))) > 0;

  publico := jsonb_strip_nulls(jsonb_build_object(
    'local', nullif(left(trim(c ->> 'local'), 120), ''),
    'publico', case when jsonb_typeof(c -> 'publico') = 'number' then c -> 'publico' end,
    'voluntarios', case when jsonb_typeof(c -> 'voluntarios') = 'number' then c -> 'voluntarios' end,
    'resumo', nullif(left(trim(c ->> 'resumo'), 3000), ''),
    'servido', itens,
    'receitas', case when jsonb_typeof(c -> 'receitas') = 'number' then c -> 'receitas' end,
    'despesas', case when jsonb_typeof(c -> 'despesas') = 'number' then c -> 'despesas' end
  ));
  if publico::text ~ '[[:alnum:]._-]+@[[:alnum:]-]+\.[[:alpha:]]'
     or publico::text ~ '[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}'
     or publico::text ~ '\(?[0-9]{2}\)?[ ]*9?[ ]?[0-9]{4}[-. ]?[0-9]{4}' then
    raise exception 'O texto tem um telefone, e-mail ou documento. Tire antes de publicar.' using errcode = 'P0001';
  end if;

  insert into public.publicacoes_site (acao_id, documento_id, titulo, data, conteudo, publicado_por, publicado_em)
  values (a.id, p_documento, a.nome, a.data, publico, public.membro_atual_id(), now())
  on conflict (acao_id) do update
    set documento_id = excluded.documento_id, titulo = excluded.titulo, data = excluded.data,
        conteudo = excluded.conteudo, publicado_por = excluded.publicado_por, publicado_em = excluded.publicado_em;
end;
$$;

create or replace function public.tirar_do_site(p_acao uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.ve_restritos() then
    raise exception 'Só a Diretoria, o Jurídico e o Super Admin tiram do site.' using errcode = 'P0001';
  end if;
  delete from public.publicacoes_site where acao_id = p_acao;
end;
$$;

-- O que o site recebe, sem login: só isto. Não diz quem publicou.
create or replace function public.transparencia_do_site()
returns table (titulo text, data date, conteudo jsonb)
language sql stable security definer set search_path = public
as $$
  select p.titulo, p.data, p.conteudo from public.publicacoes_site p order by p.data desc, p.titulo limit 500;
$$;

revoke execute on function public.publicar_no_site(bigint, jsonb) from public, anon;
revoke execute on function public.tirar_do_site(uuid) from public, anon;
revoke execute on function public.transparencia_do_site() from public;
grant execute on function public.publicar_no_site(bigint, jsonb) to authenticated;
grant execute on function public.tirar_do_site(uuid) to authenticated;
grant execute on function public.transparencia_do_site() to anon, authenticated;

-- Conferência: deve aparecer site_le = true, visitante_publica = false, visitante_ve_tabela = false.
select has_function_privilege('anon', 'public.transparencia_do_site()', 'execute') as site_le,
       has_function_privilege('anon', 'public.publicar_no_site(bigint, jsonb)', 'execute') as visitante_publica,
       has_table_privilege('anon', 'public.publicacoes_site', 'select') as visitante_ve_tabela,
       (select count(*) from public.publicacoes_site) as publicados;
