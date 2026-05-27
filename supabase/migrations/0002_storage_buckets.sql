-- ============================================================================
-- Migration 0002: Storage buckets for site assets and 3D scenes
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('site-assets', 'site-assets', true, 10485760, null),
  ('scenes-3d',  'scenes-3d',  true, 10485760, null)
on conflict (id) do nothing;

-- Site-assets: user can read public bucket, write only to their own site folder
create policy "site_assets_public_read"
  on storage.objects for select
  using (bucket_id = 'site-assets');

create policy "site_assets_owner_write"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'site-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "site_assets_owner_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'site-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3D scenes bucket: curated by admin via service role; public read only
create policy "scenes_3d_public_read_storage"
  on storage.objects for select
  using (bucket_id = 'scenes-3d');
