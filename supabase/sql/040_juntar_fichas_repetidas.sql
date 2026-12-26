-- AEF Hub: junta as 12 fichas repetidas criadas pelas inscrições de 14 a 16/12/2026.
-- São pessoas que já tinham ficha e ganharam outra porque o nome foi escrito diferente.
-- A equipe conferiu os pares em 26/12/2026.
-- O QUE FAZ: tudo da ficha nova (inscrição, presença, sorteio...) passa para a ficha antiga, a antiga
-- recebe WhatsApp, nascimento e o que mais estava em branco, e a ficha nova É APAGADA.
-- Antes de mexer, guarda uma cópia de tudo em copia_seguranca.juncao_040 (o app não enxerga).
-- É tudo ou nada: se algo não for o esperado, para com um aviso e não muda nada.
-- Pode rodar de novo sem problema: da segunda vez não acha mais nada para juntar.

create schema if not exists copia_seguranca;
revoke all on schema copia_seguranca from public;
create table if not exists copia_seguranca.juncao_040 (
  id bigint generated always as identity primary key,
  tabela text not null,
  ficha_nova uuid,
  ficha_antiga uuid,
  linha jsonb not null,
  guardado_em timestamptz not null default now()
);
alter table copia_seguranca.juncao_040 enable row level security;

do $$
declare
  r record;
  fk record;
  n integer;
  v_campos text;
begin
  lock table public.voluntarios in share row exclusive mode;

  create temp table pares_040 on commit drop as
  with p as (
    select v.id, v.origem, v.cadastrado_em, public.nome_chave(v.nome) as chave,
           split_part(public.nome_chave(v.nome), ' ', 1) as primeiro,
           array(select w from unnest(string_to_array(public.nome_chave(v.nome), ' ')) w
                  where w not in ('da', 'de', 'do', 'das', 'dos', 'e')) as palavras,
           (v.origem = 'inscricao' and (v.cadastrado_em at time zone 'America/Belem')::date
              between date '2026-12-14' and date '2026-12-16') as nova
    from public.voluntarios v
  )
  select n.id as nova_id, a.id as antiga_id
  from p n join p a on a.primeiro = n.primeiro and not a.nova and a.cadastrado_em < n.cadastrado_em
   and (n.chave = a.chave
        or (cardinality(n.palavras) >= 2 and cardinality(a.palavras) >= 2
            and (n.palavras <@ a.palavras or a.palavras <@ n.palavras)))
  where n.nova;

  select count(*) into n from pares_040;
  if n = 0 then
    raise notice 'Nada para juntar.';
    return;
  end if;
  if n <> 12 or (select count(distinct nova_id) from pares_040) <> 12 or (select count(distinct antiga_id) from pares_040) <> 12 then
    raise exception 'Esperava 12 pares e achei %. Nada foi mudado.', n;
  end if;

  -- 1. cópia das fichas e dos sorteios
  insert into copia_seguranca.juncao_040 (tabela, ficha_nova, ficha_antiga, linha)
  select 'voluntarios', x.nova_id, x.antiga_id, to_jsonb(v)
    from pares_040 x join public.voluntarios v on v.id in (x.nova_id, x.antiga_id);
  insert into copia_seguranca.juncao_040 (tabela, linha)
  select 'acoes.sorteio', jsonb_build_object('id', a.id, 'sorteio', a.sorteio)
    from public.acoes a
   where exists (select 1 from pares_040 x where strpos(a.sorteio::text, x.nova_id::text) > 0);

  -- 2. em cada tabela ligada às fichas: guarda uma cópia e passa para a ficha antiga
  for fk in
    select c.conrelid::regclass as tabela, a.attname as coluna
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.voluntarios'::regclass and cardinality(c.conkey) = 1
  loop
    execute format('insert into copia_seguranca.juncao_040 (tabela, ficha_nova, ficha_antiga, linha)
                    select %L, x.nova_id, x.antiga_id, to_jsonb(t) from %s t join pares_040 x on t.%I = x.nova_id', fk.tabela, fk.tabela, fk.coluna);
    begin
      execute format('update %s t set %I = x.antiga_id from pares_040 x where t.%I = x.nova_id', fk.tabela, fk.coluna, fk.coluna);
    exception when unique_violation then
      raise exception 'Em %, as duas fichas de uma mesma pessoa já têm registro. Nada foi mudado.', fk.tabela;
    end;
  end loop;

  -- 3. o sorteio guarda o código da ficha dentro dele
  for r in select * from pares_040 loop
    update public.acoes set sorteio = replace(sorteio::text, r.nova_id::text, r.antiga_id::text)::jsonb
     where strpos(sorteio::text, r.nova_id::text) > 0;
  end loop;

  -- 4. apaga a ficha nova (já sem nada ligado a ela) e completa a antiga
  create temp table novas_040 on commit drop as
    select x.antiga_id, v.* from pares_040 x join public.voluntarios v on v.id = x.nova_id;
  delete from public.voluntarios v using pares_040 x where v.id = x.nova_id;

  select string_agg(format('%1$I = coalesce(v.%1$I, n.%1$I)', attname), ', ') into v_campos
    from pg_attribute
   where attrelid = 'public.voluntarios'::regclass and attnum > 0 and not attisdropped and attgenerated = ''
     and attname not in ('id', 'nome', 'origem', 'status', 'tags', 'whatsapp', 'contato_emergencia', 'autoriza_imagem', 'cadastrado_em', 'criado_em');
  execute 'update public.voluntarios v set ' || v_campos || ',
      nome = case when length(n.nome) > length(v.nome) then n.nome else v.nome end,
      whatsapp = coalesce(n.whatsapp, v.whatsapp),
      contato_emergencia = coalesce(n.contato_emergencia, v.contato_emergencia),
      autoriza_imagem = n.autoriza_imagem,
      status = case when ''penalizado'' in (v.status, n.status) then ''penalizado''
                    when ''ativo'' in (v.status, n.status) then ''ativo'' else v.status end,
      tags = (select coalesce(array_agg(distinct t), ''{}'') from unnest(v.tags || n.tags) t)
    from novas_040 n where v.id = n.antiga_id';
end;
$$;

-- Conferência: 12 fichas juntadas, 0 repetidas sobrando
select count(distinct ficha_nova) as fichas_juntadas,
       count(distinct ficha_nova) filter (where exists (select 1 from public.voluntarios v where v.id = ficha_nova)) as repetidas_sobrando,
       (select count(*) from public.voluntarios) as total_de_fichas,
       (select count(*) from copia_seguranca.juncao_040) as linhas_na_copia
from copia_seguranca.juncao_040;