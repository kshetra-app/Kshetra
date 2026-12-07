BEGIN;

-- Unpublished files never need a client-side read or signed URL. The API
-- serves published images only after checking the viewer and current version.
DROP POLICY personal_media_own_draft_read ON storage.objects;
DROP POLICY personal_media_own_draft_delete ON storage.objects;
DROP POLICY personal_media_draft_read_boundary ON storage.objects;
DROP POLICY personal_media_draft_delete_boundary ON storage.objects;
CREATE POLICY personal_media_server_read ON storage.objects AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (bucket_id <> 'personal-media');
CREATE POLICY personal_media_server_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO anon, authenticated
  USING (bucket_id <> 'personal-media');
DROP FUNCTION public.can_discard_personal_media_upload(text);

CREATE FUNCTION public.require_fresh_personal_media_upload()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.object_path IS NULL OR EXISTS (
    SELECT 1 FROM public.personal_page_media
    WHERE user_id = NEW.user_id AND kind = NEW.kind AND object_path = NEW.object_path
  ) THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'personal-media' AND name = NEW.object_path
      AND created_at > now() - interval '1 hour'
  ) THEN
    RAISE EXCEPTION 'Choose the image again before saving' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.require_fresh_personal_media_upload() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER require_fresh_personal_media_upload
  BEFORE INSERT OR UPDATE OF object_path ON public.personal_page_media
  FOR EACH ROW EXECUTE FUNCTION public.require_fresh_personal_media_upload();

CREATE INDEX personal_status_retention_idx ON public.personal_page_media (published_at)
  WHERE kind = 'status';
CREATE INDEX personal_media_object_path_idx ON public.personal_page_media (object_path)
  WHERE object_path IS NOT NULL;

CREATE FUNCTION public.prune_expired_personal_media()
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
    AND NOT EXISTS (SELECT 1 FROM public.personal_page_media media WHERE media.object_path = object.name)
  ORDER BY object.created_at, object.name
  LIMIT 200;
END;
$$;
REVOKE ALL ON FUNCTION public.prune_expired_personal_media() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_expired_personal_media() TO service_role;

COMMIT;
