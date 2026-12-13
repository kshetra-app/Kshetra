BEGIN;

-- Serialize reassignments of the same installation token when accounts switch.
CREATE OR REPLACE FUNCTION public.register_poligram_push_token(
  p_user_id uuid, p_token text, p_platform text, p_device_name text
) RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_token, 0));
  UPDATE public.push_tokens
  SET is_active = false
  WHERE token = p_token AND user_id <> p_user_id AND is_active;
  INSERT INTO public.push_tokens (user_id, token, platform, device_name, is_active)
  VALUES (p_user_id, p_token, p_platform, p_device_name, true)
  ON CONFLICT (user_id, token) DO UPDATE SET
    platform = EXCLUDED.platform, device_name = EXCLUDED.device_name, is_active = true;
END;
$$;

REVOKE ALL ON FUNCTION public.register_poligram_push_token(uuid, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_poligram_push_token(uuid, text, text, text) TO service_role;

-- The notification inbox already subscribes with the recipient's authenticated identity.
-- Its existing per-user SELECT policy also applies to Realtime changes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notification_log'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notification_log;
  END IF;
END $$;

COMMIT;
