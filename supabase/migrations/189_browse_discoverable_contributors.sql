BEGIN;

-- Browse the same opted-in membership directory even before a name is entered.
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
  IF viewer IS NULL OR needle IS NULL
    OR (needle <> '' AND (char_length(needle) NOT BETWEEN 2 AND 80 OR needle !~ '[[:alnum:]]'))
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
    AND (needle = '' OR lower(profile.display_name) LIKE ('%' || escaped || '%'))
    AND NOT EXISTS (
      SELECT FROM public.blocked_users block
      WHERE (block.blocker_id = viewer AND block.blocked_id = profile.user_id)
         OR (block.blocker_id = profile.user_id AND block.blocked_id = viewer)
    )
  ORDER BY CASE WHEN needle = '' THEN
      CASE WHEN EXISTS (
        SELECT FROM public.posts post
        WHERE post.author_id = profile.user_id AND post.publisher_page_id IS NULL
          AND post.parent_id IS NULL AND NOT post.is_deleted
          AND post.review_status IN ('approved', 'previously_published')
      ) OR EXISTS (
        SELECT FROM public.political_shorts short
        WHERE short.uploaded_by = profile.user_id AND short.publisher_page_id IS NULL
          AND short.status = 'approved' AND short.video_url LIKE '%.mp4'
          AND short.video_url NOT LIKE 'http%'
      ) OR EXISTS (
        SELECT FROM public.live_events event
        WHERE event.reporter_id = profile.user_id::text AND event.visibility_mode = 'public'
          AND event.affiliation_id IS NULL AND event.active_brand_kit_id IS NULL
          AND event.buffer_state IN ('cleared', 'bypassed')
          AND (event.status = 'live' OR (event.status IN ('ended', 'archived')
            AND event.raw_recording_url IS NOT NULL AND event.retention_expiry > now()))
      ) THEN 0 ELSE 1 END
    WHEN lower(profile.display_name) = needle THEN 0
                WHEN lower(profile.display_name) LIKE (escaped || '%') THEN 1 ELSE 2 END,
    lower(profile.display_name), profile.user_id
  LIMIT 21 OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.search_discoverable_people(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_discoverable_people(text, integer) TO authenticated;

COMMIT;
