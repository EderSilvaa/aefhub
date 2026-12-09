-- AEF Hub: a foto de perfil de cada membro também na lista da equipe, para o Mural
-- mostrar a foto de quem fez cada coisa. Depende de 005_equipe.sql e 016_foto_membro.sql.
-- Pode rodar de novo sem problema.

create or replace view public.equipe as
select id, nome, cargo, area, foto_url
from public.membros
where ativo and public.membro_atual_id() is not null;

revoke all on public.equipe from anon, public;
grant select on public.equipe to authenticated;
