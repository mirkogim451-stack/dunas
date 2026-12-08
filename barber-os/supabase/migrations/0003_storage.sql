-- Bucket público de imágenes. Cada barbería solo puede escribir en su carpeta: <barbershop_id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy media_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_shop_admin(((storage.foldername(name))[1])::uuid));
create policy media_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_shop_admin(((storage.foldername(name))[1])::uuid));
create policy media_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_shop_admin(((storage.foldername(name))[1])::uuid));
