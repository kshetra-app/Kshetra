BEGIN;

-- The profile editor owns presentation fields. Verification, moderation, and
-- eligibility decisions belong to server-side workflows.
CREATE OR REPLACE FUNCTION public.guard_server_managed_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role IS DISTINCT FROM 'citizen'
      OR NEW.verification_status IS DISTINCT FROM 'unverified'
      OR NEW.is_suspended IS DISTINCT FROM false
      OR NEW.suspended_until IS NOT NULL
      OR NEW.suspension_reason IS NOT NULL
    THEN
      RAISE EXCEPTION 'Profile eligibility fields are managed by Poligram' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.role IS DISTINCT FROM OLD.role
      OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
      OR NEW.is_suspended IS DISTINCT FROM OLD.is_suspended
      OR NEW.suspended_until IS DISTINCT FROM OLD.suspended_until
      OR NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason
  THEN
    RAISE EXCEPTION 'Profile eligibility fields are managed by Poligram' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_server_managed_profile_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS guard_server_managed_profile_fields ON public.user_profiles;
CREATE TRIGGER guard_server_managed_profile_fields
BEFORE INSERT OR UPDATE OF role, verification_status, is_suspended, suspended_until, suspension_reason
ON public.user_profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_server_managed_profile_fields();

COMMIT;
