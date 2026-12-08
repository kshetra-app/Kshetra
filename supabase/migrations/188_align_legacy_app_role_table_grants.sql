BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- This view is a public read surface. Publish and review through the existing
-- write paths, which enforce author and reviewer authorization.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.feed_posts_with_publisher
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.feed_posts_with_publisher TO anon, authenticated;

-- Geography can be read publicly. Keep version changes behind the existing
-- privileged import and transition paths.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.mandal_versions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.mandal_versions TO anon, authenticated;

-- Quiz attempts belong to the signed-in learner under the existing row policy.
REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.module_quiz_attempts
  FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.module_quiz_attempts FROM authenticated;
GRANT SELECT ON public.module_quiz_attempts TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
