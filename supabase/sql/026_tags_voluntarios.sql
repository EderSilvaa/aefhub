-- AEF Hub: tags dos voluntários. O RH coloca à mão o que não se descobre numa ação
-- (ex.: "Tem carro", "Primeiros socorros"). As tags do pós-ação (Destaque, Proativo, Pontual,
-- Costuma atrasar, Faltas) o Hub calcula sozinho a partir de ocorrências, notas e presença,
-- então não ficam gravadas aqui.
-- Depende de 002_voluntarios.sql. Pode rodar de novo sem problema.

-- 1. A lista de tags de cada voluntário (até 20, cada uma com até 30 letras).
alter table public.voluntarios add column if not exists tags text[] not null default '{}';

create or replace function public.tags_validas(p_tags text[])
returns boolean
language sql immutable
as $$
  select cardinality(p_tags) <= 20
     and coalesce((select bool_and(t is not null and char_length(t) between 1 and 30) from unnest(p_tags) t), true);
$$;

alter table public.voluntarios drop constraint if exists voluntarios_tags_check;
alter table public.voluntarios add constraint voluntarios_tags_check check (public.tags_validas(tags));

-- 2. Filtrar por tag fica rápido mesmo com muitos voluntários.
create index if not exists voluntarios_tags_idx on public.voluntarios using gin (tags);

-- Quem coloca e tira tags: a regra que já existe ("RH cadastra e edita voluntários"),
-- ou seja, RH e Super Admin. Nada muda nas permissões.
