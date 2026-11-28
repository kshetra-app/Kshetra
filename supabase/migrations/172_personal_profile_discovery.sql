BEGIN;

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS people_search_enabled boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.user_profiles.people_search_enabled IS
  'Member opt-in to name discovery in People and New Message. Public posts and profile links have their own visibility.';

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Resolve the operator class in an installation that enabled pg_trgm earlier.
DO $$
DECLARE
  trgm_schema name;
BEGIN
  SELECT n.nspname INTO STRICT trgm_schema
  FROM pg_catalog.pg_extension e
  JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'pg_trgm';

  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS user_profiles_people_name_idx
       ON public.user_profiles USING gin (lower(display_name) %I.gin_trgm_ops)
       WHERE people_search_enabled AND NOT is_suspended AND role <> ''party''',
    trgm_schema
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_my_people_discoverability(p_owner uuid, p_enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  viewer uuid := auth.uid();
  saved boolean;
BEGIN
  IF viewer IS NULL OR viewer IS DISTINCT FROM p_owner OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'A signed-in member and a setting are required' USING ERRCODE = '22023';
  END IF;

  UPDATE public.user_profiles
  SET people_search_enabled = p_enabled, updated_at = now()
  WHERE user_id = viewer AND NOT is_suspended AND role <> 'party'
  RETURNING people_search_enabled INTO saved;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member profile unavailable' USING ERRCODE = 'P0002';
  END IF;
  RETURN saved;
END;
$$;

CREATE OR REPLACE FUNCTION public.search_discoverable_people(p_query text, p_offset integer DEFAULT 0)
RETURNS TABLE (user_id uuid, display_name text, avatar_url text, role text, verified boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  viewer uuid := auth.uid();
  needle text := lower(btrim(p_query));
  escaped text;
BEGIN
  IF viewer IS NULL OR char_length(needle) NOT BETWEEN 2 AND 80
    OR needle IS NULL OR needle !~ '[[:alnum:]]'
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 500 THEN
    RETURN;
  END IF;

  escaped := replace(replace(replace(needle, chr(92), chr(92) || chr(92)), '%', chr(92) || '%'), '_', chr(92) || '_');
  RETURN QUERY
  SELECT profile.user_id, profile.display_name, profile.avatar_url, profile.role,
    coalesce(profile.verification_status = 'verified', false)
  FROM public.user_profiles profile
  WHERE profile.people_search_enabled
    AND NOT profile.is_suspended
    AND profile.role <> 'party'
    AND profile.user_id <> viewer
    AND lower(profile.display_name) LIKE ('%' || escaped || '%')
    AND NOT EXISTS (
      SELECT FROM public.blocked_users block
      WHERE (block.blocker_id = viewer AND block.blocked_id = profile.user_id)
         OR (block.blocker_id = profile.user_id AND block.blocked_id = viewer)
    )
  ORDER BY CASE WHEN lower(profile.display_name) = needle THEN 0
                WHEN lower(profile.display_name) LIKE (escaped || '%') THEN 1 ELSE 2 END,
    lower(profile.display_name), profile.user_id
  LIMIT 21 OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.set_my_people_discoverability(uuid, boolean),
  public.search_discoverable_people(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_people_discoverability(uuid, boolean),
  public.search_discoverable_people(text, integer) TO authenticated;

COMMIT;
