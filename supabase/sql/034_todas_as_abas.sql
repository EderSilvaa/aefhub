-- AEF Hub: todo mundo vê todas as abas. O perfil só define o setor e alguns poderes especiais
-- (Ocorrências e Acessos continuam só com o RH e o Super Admin). Pode rodar de novo sem problema.
alter table public.membros
  alter column modulos set default array['dashboard','rh','operacoes','financeiro','marketing','juridico'];

update public.membros
  set modulos = array['dashboard','rh','operacoes','financeiro','marketing','juridico'];

select nome, perfil, modulos, ativo from public.membros order by id;
