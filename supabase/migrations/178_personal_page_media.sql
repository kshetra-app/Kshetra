BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('personal-media', 'personal-media', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

CREATE POLICY personal_media_own_upload ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'personal-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND name ~ '^[0-9a-f-]{36}/(photo|status)/[0-9a-f-]{36}\.(jpg|png|webp)$'
);

CREATE POLICY personal_media_upload_boundary ON storage.objects AS RESTRICTIVE FOR INSERT TO anon, authenticated
WITH CHECK (
  bucket_id <> 'personal-media' OR (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND name ~ '^[0-9a-f-]{36}/(photo|status)/[0-9a-f-]{36}\.(jpg|png|webp)$'
  )
);

CREATE POLICY personal_media_immutable ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon, authenticated
USING (bucket_id <> 'personal-media') WITH CHECK (bucket_id <> 'personal-media');

CREATE TABLE public.personal_page_media (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('photo', 'status')),
  version uuid NOT NULL,
  object_path text,
  body text CHECK (char_length(body) <= 280),
  audience text NOT NULL CHECK (audience IN ('everyone', 'connections', 'selected', 'only_me')),
  selected_ids uuid[] NOT NULL DEFAULT '{}',
  published_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, kind),
  CHECK (CASE WHEN audience = 'selected' THEN cardinality(selected_ids) BETWEEN 1 AND 25
              ELSE cardinality(selected_ids) = 0 END),
  CHECK (object_path IS NOT NULL OR (kind = 'status' AND body IS NOT NULL)),
  CHECK (kind <> 'photo' OR body IS NULL)
);

ALTER TABLE public.personal_page_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.personal_page_media FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.can_discard_personal_media_upload(p_path text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid()::text = split_part(p_path, '/', 1) AND NOT EXISTS (
    SELECT 1 FROM public.personal_page_media WHERE user_id = auth.uid() AND object_path = p_path
  );
$$;
REVOKE ALL ON FUNCTION public.can_discard_personal_media_upload(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_discard_personal_media_upload(text) TO anon, authenticated;
CREATE POLICY personal_media_draft_read_boundary ON storage.objects AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (bucket_id <> 'personal-media' OR public.can_discard_personal_media_upload(name));
CREATE POLICY personal_media_draft_delete_boundary ON storage.objects AS RESTRICTIVE FOR DELETE TO anon, authenticated
  USING (bucket_id <> 'personal-media' OR public.can_discard_personal_media_upload(name));
CREATE POLICY personal_media_own_draft_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'personal-media' AND public.can_discard_personal_media_upload(name));
CREATE POLICY personal_media_own_draft_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'personal-media' AND public.can_discard_personal_media_upload(name));

CREATE FUNCTION public.protect_managed_avatar_projection()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND OLD.avatar_url IS DISTINCT FROM NEW.avatar_url
    AND EXISTS (SELECT 1 FROM public.personal_page_media WHERE user_id = OLD.user_id AND kind = 'photo') THEN
    RAISE EXCEPTION 'Manage this photo from the profile photo editor' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_managed_avatar_projection() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER protect_managed_avatar_projection BEFORE UPDATE OF avatar_url ON public.user_profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_managed_avatar_projection();

CREATE FUNCTION public.personal_media_connection(p_owner uuid, p_viewer uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_viewer IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.conversations WHERE status = 'accepted'
      AND ((participant_one = p_owner AND participant_two = p_viewer)
        OR (participant_one = p_viewer AND participant_two = p_owner)))
    OR (EXISTS (SELECT 1 FROM public.user_follows WHERE follower_id = p_owner AND followed_id = p_viewer)
      AND EXISTS (SELECT 1 FROM public.user_follows WHERE follower_id = p_viewer AND followed_id = p_owner))
  );
$$;

CREATE FUNCTION public.personal_media_blocked(p_owner uuid, p_viewer uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.blocked_users
    WHERE (blocker_id = p_owner AND blocked_id = p_viewer)
       OR (blocker_id = p_viewer AND blocked_id = p_owner));
$$;

CREATE FUNCTION public.read_personal_page_media(p_owner uuid, p_viewer uuid)
RETURNS TABLE (kind text, version uuid, object_path text, body text, audience text,
  selected_ids uuid[], published_at timestamptz, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT media.kind, media.version, media.object_path, media.body,
    CASE WHEN p_viewer = p_owner THEN media.audience END,
    CASE WHEN p_viewer = p_owner THEN media.selected_ids END,
    media.published_at,
    CASE WHEN media.kind = 'status' THEN media.published_at + interval '24 hours' END
  FROM public.personal_page_media media
  JOIN public.user_profiles profile USING (user_id)
  WHERE media.user_id = p_owner AND NOT profile.is_suspended AND profile.role <> 'party'
    AND (media.kind = 'photo' OR media.published_at > now() - interval '24 hours' OR p_viewer = p_owner)
    AND NOT public.personal_media_blocked(p_owner, p_viewer)
    AND (p_viewer = p_owner OR media.audience = 'everyone'
      OR (media.audience IN ('connections', 'selected')
        AND public.personal_media_connection(p_owner, p_viewer)
        AND (media.audience = 'connections' OR p_viewer = ANY(media.selected_ids))));
$$;

CREATE FUNCTION public.list_personal_media_connections(p_owner uuid, p_query text, p_offset integer)
RETURNS TABLE (id uuid, display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH connections AS (
    SELECT followed_id AS id FROM public.user_follows WHERE follower_id = p_owner
    UNION
    SELECT CASE WHEN participant_one = p_owner THEN participant_two ELSE participant_one END
    FROM public.conversations
    WHERE status = 'accepted' AND (participant_one = p_owner OR participant_two = p_owner)
  )
  SELECT profile.user_id, profile.display_name
  FROM connections JOIN public.user_profiles profile ON profile.user_id = connections.id
  WHERE profile.user_id <> p_owner AND NOT profile.is_suspended AND profile.role <> 'party'
    AND NOT public.personal_media_blocked(p_owner, profile.user_id)
    AND public.personal_media_connection(p_owner, profile.user_id)
    AND strpos(lower(profile.display_name), lower(coalesce(p_query, ''))) > 0
  ORDER BY lower(profile.display_name), profile.user_id
  LIMIT 26 OFFSET greatest(0, least(coalesce(p_offset, 0), 2000));
$$;

CREATE FUNCTION public.write_personal_page_media(p_owner uuid, p_kind text, p_action text,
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
    OR (p_path IS NOT NULL AND (p_path !~ ('^' || p_owner::text || '/' || p_kind || '/[0-9a-f-]{36}\.(jpg|png|webp)$')
      OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'personal-media' AND name = p_path)))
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

REVOKE ALL ON FUNCTION public.personal_media_connection(uuid, uuid), public.personal_media_blocked(uuid, uuid),
  public.read_personal_page_media(uuid, uuid), public.list_personal_media_connections(uuid, text, integer),
  public.write_personal_page_media(uuid, text, text, uuid, uuid, text, text, text, uuid[], text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_personal_page_media(uuid, uuid),
  public.list_personal_media_connections(uuid, text, integer),
  public.write_personal_page_media(uuid, text, text, uuid, uuid, text, text, text, uuid[], text) TO service_role;

COMMIT;
