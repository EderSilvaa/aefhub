-- AEF Hub: foto de perfil de cada membro da equipe, que ele mesmo troca pelo perfil.
-- Depende de 004_operacoes.sql (membro_atual_id). Cole no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema.

-- 1. Onde fica a foto: o endereço público da imagem.
alter table public.membros add column if not exists foto_url text;

-- 2. Pasta de fotos. É pública para a foto aparecer no menu sem link que expira;
-- cada pessoa só envia e apaga dentro da própria pasta (o id dela).
insert into storage.buckets (id, name, public)
values ('membros-fotos', 'membros-fotos', true)
on conflict (id) do nothing;

drop policy if exists "Membro envia a própria foto" on storage.objects;
create policy "Membro envia a própria foto" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'membros-fotos' and (storage.foldername(name))[1] = public.membro_atual_id()::text);

drop policy if exists "Membro apaga a própria foto" on storage.objects;
create policy "Membro apaga a própria foto" on storage.objects
  for delete to authenticated
  using (bucket_id = 'membros-fotos' and (storage.foldername(name))[1] = public.membro_atual_id()::text);

-- 3. Gravar a foto no cadastro. Só aceita imagem da pasta da própria pessoa.
create or replace function public.definir_minha_foto(p_url text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint := public.membro_atual_id();
begin
  if v_id is null then
    raise exception 'Membro não encontrado.' using errcode = 'P0001';
  end if;
  if p_url is not null and position('/membros-fotos/' || v_id || '/' in p_url) = 0 then
    raise exception 'Foto inválida.' using errcode = 'P0001';
  end if;
  update public.membros set foto_url = p_url where id = v_id;
end;
$$;

revoke all on function public.definir_minha_foto(text) from anon, public;
grant execute on function public.definir_minha_foto(text) to authenticated;
