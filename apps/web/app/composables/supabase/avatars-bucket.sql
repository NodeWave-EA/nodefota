-- 1. Create public `avatars` bucket (2 MB file limit, image MIME types only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('avatars', 'avatars', TRUE, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
ON CONFLICT (id)
  DO UPDATE SET
    public = TRUE,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

-- 2. Drop legacy policies if present so re-runs are idempotent
DROP POLICY IF EXISTS "Public avatar read access" ON storage.objects;

DROP POLICY IF EXISTS "Users can list own avatar" ON storage.objects;

DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;

DROP POLICY IF EXISTS "Users can update own avatar" ON storage.objects;

DROP POLICY IF EXISTS "Users can delete own avatar" ON storage.objects;

-- 3. Allow authenticated operators to list/read only objects in their own `<uid>/` folder
-- (Public URLs `/storage/v1/object/public/avatars/...` bypass RLS automatically)
CREATE POLICY "Users can list own avatar" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'avatars'
    AND (storage.foldername (name))[1] = auth.uid ()::text);

-- 4. Allow authenticated operators to upload into their own `<uid>/` folder
CREATE POLICY "Users can upload own avatar" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars'
  AND (storage.foldername (name))[1] = auth.uid ()::text);

-- 5. Allow authenticated operators to overwrite their own avatar
CREATE POLICY "Users can update own avatar" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars'
    AND (storage.foldername (name))[1] = auth.uid ()::text);

-- 6. Allow authenticated operators to delete their own avatar
CREATE POLICY "Users can delete own avatar" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars'
    AND (storage.foldername (name))[1] = auth.uid ()::text);

