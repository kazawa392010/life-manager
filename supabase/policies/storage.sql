-- ===========================================================================
-- Storage buckets + policies. Run AFTER rls.sql.
--
-- All three buckets are PRIVATE (public = false). Access is only via signed
-- URLs generated server-side per request (see SupabaseDataClient.getEvidenceUrl
-- / getMotivationImageUrl / getCustomBackgroundUrl), never via public URLs.
--
-- File path convention enforced by policy, matching what the app writes:
--   task-evidence/{user_id}/{occurrence_id}/{filename}
--   motivation-images/{user_id}/{filename}
--   custom-backgrounds/{user_id}/{filename}
-- The policies below check that the first path segment equals the
-- requesting user's auth.uid(), so a user can never read or write another
-- user's files even if they guessed the path.
-- ===========================================================================

insert into storage.buckets (id, name, public)
values ('task-evidence', 'task-evidence', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('motivation-images', 'motivation-images', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('custom-backgrounds', 'custom-backgrounds', false)
on conflict (id) do nothing;

-- task-evidence ---------------------------------------------------------
create policy "evidence_storage_select_own"
  on storage.objects for select
  using (
    bucket_id = 'task-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "evidence_storage_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'task-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "evidence_storage_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'task-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- motivation-images ---------------------------------------------------------
create policy "motivation_storage_select_own"
  on storage.objects for select
  using (
    bucket_id = 'motivation-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "motivation_storage_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'motivation-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "motivation_storage_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'motivation-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- custom-backgrounds (Phase 4 — feature_phase4_custom_background) ----------
create policy "background_storage_select_own"
  on storage.objects for select
  using (
    bucket_id = 'custom-backgrounds'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "background_storage_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'custom-backgrounds'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "background_storage_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'custom-backgrounds'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
