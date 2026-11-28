BEGIN;
SET LOCAL lock_timeout = '3s';

DO $$
DECLARE
  member uuid := gen_random_uuid();
  viewer uuid := gen_random_uuid();
  candidate uuid;
BEGIN
  IF has_function_privilege('anon', 'public.search_discoverable_people(text,integer)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.set_my_people_discoverability(uuid,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous callers received discovery access';
  END IF;

  INSERT INTO auth.users (id, email, raw_app_meta_data)
  VALUES (member, member || '@example.test', '{}'), (viewer, viewer || '@example.test', '{}');
  INSERT INTO public.user_profiles (user_id, display_name, role)
  VALUES (member, 'అన్వేషణ పరీక్ష', 'citizen'), (viewer, 'Discovery QA Viewer', 'citizen')
  ON CONFLICT (user_id) DO UPDATE SET display_name = EXCLUDED.display_name, role = EXCLUDED.role;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', viewer::text, true);
  IF EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ', 0)) THEN
    RAISE EXCEPTION 'A member was discoverable by default';
  END IF;
  BEGIN
    PERFORM public.set_my_people_discoverability(member, true);
    RAISE EXCEPTION 'A member changed another member''s preference';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', member::text, true);
  IF NOT public.set_my_people_discoverability(member, true)
    OR EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ', 0)) THEN
    RAISE EXCEPTION 'Opt-in failed or returned the searcher themselves';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', viewer::text, true);
  IF NOT EXISTS (SELECT FROM public.search_discoverable_people(' అన్వేషణ ', 0) WHERE user_id = member)
    OR EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ%', 0))
    OR EXISTS (SELECT FROM public.search_discoverable_people('అ', 0)) THEN
    RAISE EXCEPTION 'Name matching failed or treated input as a pattern';
  END IF;
  INSERT INTO public.blocked_users (blocker_id, blocked_id) VALUES (viewer, member);
  IF EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ', 0)) THEN
    RAISE EXCEPTION 'A blocked result was returned';
  END IF;
  DELETE FROM public.blocked_users WHERE blocker_id = viewer AND blocked_id = member;
  PERFORM set_config('request.jwt.claim.sub', member::text, true);
  INSERT INTO public.blocked_users (blocker_id, blocked_id) VALUES (member, viewer);
  PERFORM set_config('request.jwt.claim.sub', viewer::text, true);
  IF EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ', 0)) THEN
    RAISE EXCEPTION 'A member who blocked the searcher was returned';
  END IF;

  RESET ROLE;
  DELETE FROM public.blocked_users WHERE blocker_id = member AND blocked_id = viewer;
  UPDATE public.user_profiles SET is_suspended = true WHERE user_id = member;
  IF EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ', 0)) THEN
    RAISE EXCEPTION 'Suspended profile was returned';
  END IF;
  UPDATE public.user_profiles SET is_suspended = false WHERE user_id = member;
  PERFORM set_config('request.jwt.claim.sub', member::text, true);
  IF public.set_my_people_discoverability(member, false) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Could not save opt-out';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', viewer::text, true);
  IF EXISTS (SELECT FROM public.search_discoverable_people('అన్వేషణ', 0))
    OR NOT EXISTS (SELECT FROM public.user_profiles WHERE user_id = member) THEN
    RAISE EXCEPTION 'Search opt-out affected the public profile or returned it in search';
  END IF;

  FOR i IN 1..23 LOOP
    candidate := gen_random_uuid();
    INSERT INTO auth.users (id, email, raw_app_meta_data) VALUES (candidate, candidate || '@example.test', '{}');
    INSERT INTO public.user_profiles (user_id, display_name, role, people_search_enabled)
    VALUES (candidate, 'Directory Pagination QA ' || lpad(i::text, 2, '0'), 'citizen', true)
    ON CONFLICT (user_id) DO UPDATE SET
      display_name = EXCLUDED.display_name, role = EXCLUDED.role, people_search_enabled = true;
  END LOOP;
  IF (SELECT count(*) FROM public.search_discoverable_people('directory pagination qa', 0)) <> 21
    OR (SELECT count(*) FROM public.search_discoverable_people('Directory Pagination QA', 20)) <> 3 THEN
    RAISE EXCEPTION 'Result window or next page is incorrect';
  END IF;
  IF NOT EXISTS (
    SELECT FROM public.search_discoverable_people('Directory Pagination QA', 20)
    WHERE display_name = 'Directory Pagination QA 21'
  ) THEN
    RAISE EXCEPTION 'Page ordering is unstable';
  END IF;
END;
$$;

SELECT 'people_discovery_checks_passed' AS result;
ROLLBACK;
