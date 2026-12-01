BEGIN;

-- Hosted Live uses a restricted search path. The device counter also runs
-- for other contributor actions, so resolve the existing table explicitly.
CREATE OR REPLACE FUNCTION public.increment_device_action_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.contributor_devices
  SET action_count = action_count + 1,
      last_seen_at = now()
  WHERE user_id = NEW.user_id
    AND device_unique_id = NEW.device_unique_id;
  RETURN NEW;
END;
$$;

COMMIT;
