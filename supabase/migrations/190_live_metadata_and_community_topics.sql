BEGIN;

-- Add or retire topics here without replacing a mobile release.
-- Keep codes stable because Live stores the code and Feed/Shorts use it as a hashtag.
-- Built-in topics reuse existing translation keys. New topics can supply language labels in labels.
CREATE TABLE public.community_topics (
  code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{0,39}$' AND code <> 'all'),
  label_key text,
  labels jsonb NOT NULL CHECK (
    jsonb_typeof(labels) = 'object' AND coalesce(length(btrim(labels->>'en')), 0) > 0
  ),
  enabled boolean NOT NULL DEFAULT true,
  for_live boolean NOT NULL DEFAULT true,
  for_posts boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100
);

ALTER TABLE public.community_topics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.community_topics FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.community_topics TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_topics TO service_role;
CREATE POLICY "Read community topics" ON public.community_topics FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.community_topics (code, label_key, labels, for_live, for_posts, sort_order) VALUES
  ('general', 'lmx.categories.general', '{"en":"General"}', true, false, 10),
  ('civic', 'lmx.categories.civic', '{"en":"Civic / Infra"}', true, true, 20),
  ('governance', 'onboarding.interests.governance', '{"en":"Governance"}', true, true, 30),
  ('elections', 'onboarding.interests.elections', '{"en":"Elections"}', true, true, 40),
  ('education', 'onboarding.interests.education', '{"en":"Education"}', true, true, 50),
  ('healthcare', 'onboarding.interests.healthcare', '{"en":"Healthcare"}', true, true, 60),
  ('economy', 'onboarding.interests.economy', '{"en":"Economy"}', true, true, 70),
  ('environment', 'onboarding.interests.environment', '{"en":"Environment"}', true, true, 80),
  ('agriculture', 'onboarding.interests.agriculture', '{"en":"Agriculture"}', true, true, 90),
  ('technology', 'onboarding.interests.technology', '{"en":"Technology"}', true, true, 100),
  ('traffic', 'lmx.categories.traffic', '{"en":"Traffic"}', true, true, 110),
  ('weather', 'lmx.categories.weather', '{"en":"Weather"}', true, true, 120),
  ('breaking_news', 'lmx.categories.breakingNews', '{"en":"Breaking News"}', true, false, 130),
  ('emergency', 'lmx.categories.emergency', '{"en":"Emergency"}', true, false, 140);

ALTER TABLE public.live_events
  ADD COLUMN title text CHECK (
    title IS NULL OR (title = btrim(title) AND char_length(title) BETWEEN 3 AND 100 AND title ~ '[^[:space:]]')
  ),
  ALTER COLUMN issue_category DROP DEFAULT,
  DROP CONSTRAINT IF EXISTS live_events_issue_category_check,
  ADD CONSTRAINT live_events_topic_fk FOREIGN KEY (issue_category) REFERENCES public.community_topics(code);

CREATE FUNCTION public.check_new_live_event_details() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.title IS NULL THEN
    RAISE EXCEPTION 'Enter a broadcast title' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.community_topics
    WHERE code = NEW.issue_category AND enabled AND for_live
  ) THEN
    RAISE EXCEPTION 'Select an available Live category' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER check_new_live_event_details BEFORE INSERT ON public.live_events
FOR EACH ROW EXECUTE FUNCTION public.check_new_live_event_details();

-- Keep the existing hosted creation and action fingerprint in one transaction.

CREATE OR REPLACE FUNCTION public.create_hosted_live_event(
  p_reporter_id uuid,
  p_event jsonb,
  p_device_context jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event public.live_events%ROWTYPE;
  v_kyc_id uuid;
  v_kyc_status text;
  v_staging_test boolean := coalesce(p_event->'staging_test' = 'true'::jsonb, false);
BEGIN
  IF v_staging_test THEN
    PERFORM id
    FROM auth.users
    WHERE id = p_reporter_id
      AND raw_app_meta_data->'poligram_staging_live_test' = 'true'::jsonb
      AND email_confirmed_at IS NOT NULL
      AND (banned_until IS NULL OR banned_until <= now())
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The account has no active Live testing permission' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id, status INTO v_kyc_id, v_kyc_status
  FROM public.creator_kyc_records
  WHERE user_id = p_reporter_id
  FOR SHARE;

  IF v_kyc_status IN ('suspended', 'revoked')
    OR (NOT v_staging_test AND v_kyc_status IS DISTINCT FROM 'verified') THEN
    RAISE EXCEPTION 'A verified contributor is required to open Live Studio'
      USING ERRCODE = '42501';
  END IF;

  IF v_kyc_status IS DISTINCT FROM 'verified' THEN
    v_kyc_id := NULL;
  END IF;

  v_event := jsonb_populate_record(NULL::public.live_events, p_event);
  INSERT INTO public.live_events (
    id, stream_id, reporter_id, reporter_name, title, accreditation_tier,
    state_code, district_name, constituency_ac_no, locality, issue_category, tags, language,
    media_playback_hls, visibility_mode, buffer_state, status,
    credibility_score, buffer_seconds, viewer_count, peak_viewers
  ) VALUES (
    v_event.id, v_event.stream_id, p_reporter_id::text, v_event.reporter_name,
    v_event.title, v_event.accreditation_tier, v_event.state_code, v_event.district_name,
    v_event.constituency_ac_no, v_event.locality, v_event.issue_category,
    coalesce(v_event.tags, '{}'), coalesce(v_event.language, 'en'),
    v_event.media_playback_hls, 'public', 'buffering', 'preparing', NULL, NULL, NULL, NULL
  ) RETURNING * INTO v_event;

  INSERT INTO public.action_fingerprints (
    user_id, kyc_id, action_type, content_type, content_id,
    device_brand, device_model, device_os, device_os_version, device_unique_id,
    app_version, app_build, screen_name
  ) VALUES (
    p_reporter_id, v_kyc_id, 'go_live', 'live_stream', v_event.id::text,
    nullif(left(p_device_context->>'brand', 80), ''),
    nullif(left(p_device_context->>'model', 160), ''),
    nullif(left(p_device_context->>'os', 24), ''),
    nullif(left(p_device_context->>'osVersion', 40), ''),
    nullif(left(p_device_context->>'installationId', 128), ''),
    nullif(left(p_device_context->>'appVersion', 40), ''),
    nullif(left(p_device_context->>'appBuild', 40), ''),
    CASE WHEN v_staging_test THEN 'go_live_staging_test' ELSE 'go_live' END
  );

  RETURN to_jsonb(v_event);
END;
$$;

REVOKE ALL ON FUNCTION public.create_hosted_live_event(uuid, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_hosted_live_event(uuid, jsonb, jsonb)
  TO service_role;

COMMIT;

