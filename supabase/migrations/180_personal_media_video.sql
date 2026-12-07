BEGIN;

UPDATE storage.buckets
SET file_size_limit = 12582912,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4']
WHERE id = 'personal-media';

-- Clients may upload source video. Only the media processor creates playback
-- and cover objects, and clients still have no direct object read permission.
ALTER POLICY personal_media_own_upload ON storage.objects WITH CHECK (
  bucket_id = 'personal-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND name ~ '^[0-9a-f-]{36}/(photo|status)/[0-9a-f-]{36}\.(jpg|png|webp|mp4)$'
);
ALTER POLICY personal_media_upload_boundary ON storage.objects WITH CHECK (
  bucket_id <> 'personal-media' OR (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND name ~ '^[0-9a-f-]{36}/(photo|status)/[0-9a-f-]{36}\.(jpg|png|webp|mp4)$'
  )
);

CREATE OR REPLACE FUNCTION public.write_personal_page_media(p_owner uuid, p_kind text, p_action text,
  p_expected uuid, p_version uuid, p_path text, p_body text, p_audience text, p_selected uuid[],
  p_public_avatar_url text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous public.personal_page_media;
  selection uuid[] := coalesce(p_selected, '{}');
BEGIN
  PERFORM 1 FROM public.user_profiles
  WHERE user_id = p_owner AND NOT is_suspended AND role <> 'party' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personal profile unavailable' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO previous FROM public.personal_page_media WHERE user_id = p_owner AND kind = p_kind;
  IF previous.version IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'The update changed. Reload and try again.' USING ERRCODE = '40001';
  END IF;

  IF p_action = 'remove' THEN
    DELETE FROM public.personal_page_media WHERE user_id = p_owner AND kind = p_kind;
    IF p_kind = 'photo' THEN
      UPDATE public.user_profiles SET avatar_url = NULL, updated_at = now() WHERE user_id = p_owner;
    END IF;
    RETURN previous.object_path;
  END IF;

  IF p_kind = 'status' AND NOT EXISTS (
    SELECT 1 FROM public.creator_kyc_records WHERE user_id = p_owner AND status = 'verified'
  ) THEN
    RAISE EXCEPTION 'Verify your contributor profile to share a status' USING ERRCODE = '42501';
  END IF;
  IF p_kind NOT IN ('photo', 'status') OR p_action <> 'publish'
    OR p_audience NOT IN ('everyone', 'connections', 'selected', 'only_me')
    OR (p_kind = 'photo' AND (p_path IS NULL OR p_body IS NOT NULL))
    OR (p_kind = 'status' AND p_path IS NULL AND nullif(btrim(p_body), '') IS NULL)
    OR (p_kind = 'photo' AND p_audience = 'everyone' AND p_public_avatar_url IS NULL)
    OR (p_path IS NOT NULL AND (p_path !~ ('^' || p_owner::text || '/' || p_kind || '/[0-9a-f-]{36}\.(jpg|png|webp|play\.mp4)$')
      OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'personal-media' AND name = p_path)
      OR (right(p_path, 9) = '.play.mp4' AND NOT EXISTS (
        SELECT 1 FROM storage.objects WHERE bucket_id = 'personal-media'
          AND name = left(p_path, -9) || '.cover.jpg'))))
    OR (p_audience = 'selected' AND (
      cardinality(selection) NOT BETWEEN 1 AND 25
      OR (SELECT count(DISTINCT value) FROM unnest(selection) AS picked(value)) <> cardinality(selection)
      OR EXISTS (SELECT 1 FROM unnest(selection) AS picked(value) WHERE value = p_owner
        OR public.personal_media_blocked(p_owner, value)
        OR NOT public.personal_media_connection(p_owner, value))
    ))
    OR (p_audience <> 'selected' AND cardinality(selection) <> 0)
  THEN RAISE EXCEPTION 'Invalid personal media or audience' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.personal_page_media (user_id, kind, version, object_path, body, audience, selected_ids, published_at)
  VALUES (p_owner, p_kind, p_version, p_path, nullif(btrim(p_body), ''), p_audience, selection, now())
  ON CONFLICT (user_id, kind) DO UPDATE SET version = excluded.version, object_path = excluded.object_path,
    body = excluded.body, audience = excluded.audience, selected_ids = excluded.selected_ids,
    published_at = excluded.published_at;
  IF p_kind = 'photo' THEN
    UPDATE public.user_profiles SET avatar_url = CASE WHEN p_audience = 'everyone' THEN p_public_avatar_url END,
      updated_at = now() WHERE user_id = p_owner;
  END IF;
  RETURN CASE WHEN previous.object_path IS DISTINCT FROM p_path THEN previous.object_path END;
END;
$$;

CREATE OR REPLACE FUNCTION public.prune_expired_personal_media()
RETURNS TABLE (object_path text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Viewing is already blocked at 24 hours. Keep the version for one more day
  -- so an edit started near expiry can recover before the row is reclaimed.
  DELETE FROM public.personal_page_media
  WHERE ctid IN (
    SELECT media.ctid FROM public.personal_page_media media
    WHERE media.kind = 'status' AND media.published_at < now() - interval '48 hours'
    ORDER BY media.published_at LIMIT 200 FOR UPDATE SKIP LOCKED
  );

  -- Use the storage API to remove the returned names and their bytes.
  -- The one-hour publication window prevents this batch racing a new attach.
  RETURN QUERY
  SELECT object.name FROM storage.objects object
  WHERE object.bucket_id = 'personal-media' AND object.created_at < now() - interval '24 hours'
    AND NOT EXISTS (SELECT 1 FROM public.personal_page_media media WHERE media.object_path = object.name
      OR (right(media.object_path, 9) = '.play.mp4' AND media.object_path = left(object.name, -10) || '.play.mp4'
        AND right(object.name, 10) = '.cover.jpg'))
  ORDER BY object.created_at, object.name
  LIMIT 200;
END;
$$;

COMMIT;
