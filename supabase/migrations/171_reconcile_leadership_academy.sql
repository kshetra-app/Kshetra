-- Reconcile the existing Academy catalogue and install its published progress contract.
BEGIN;

CREATE TABLE IF NOT EXISTS public.module_quiz_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    module_id UUID NOT NULL REFERENCES public.leadership_modules(id) ON DELETE CASCADE,
    score_percentage INTEGER NOT NULL CHECK (score_percentage BETWEEN 0 AND 100),
    passed BOOLEAN NOT NULL DEFAULT false,
    answers_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_module_quiz_attempts_user_mod ON public.module_quiz_attempts(user_id, module_id);

ALTER TABLE public.module_quiz_attempts ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.module_quiz_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.module_quiz_attempts TO authenticated;
GRANT SELECT, INSERT ON public.module_quiz_attempts TO service_role;
DROP POLICY IF EXISTS "Quiz attempts insert own" ON public.module_quiz_attempts;
DROP POLICY IF EXISTS "Quiz attempts read own" ON public.module_quiz_attempts;
CREATE POLICY "Quiz attempts read own" ON public.module_quiz_attempts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Preserve a module carrying progress or quiz attempts. Refuse to collapse
-- rows with different content or to discard any learner's saved records.
LOCK TABLE public.leadership_modules, public.module_progress, public.module_quiz_attempts
  IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  duplicate_title record;
  keeper uuid;
  referenced_count integer;
BEGIN
  FOR duplicate_title IN
    SELECT title, count(DISTINCT (to_jsonb(module) - 'id' - 'created_at')) AS versions
    FROM public.leadership_modules AS module
    GROUP BY title
    HAVING count(*) > 1
  LOOP
    IF duplicate_title.versions <> 1 THEN
      RAISE EXCEPTION 'Different leadership modules share title %', duplicate_title.title;
    END IF;

    SELECT count(*), (array_agg(module.id))[1] INTO referenced_count, keeper
    FROM public.leadership_modules AS module
    WHERE module.title = duplicate_title.title
      AND (EXISTS (SELECT 1 FROM public.module_progress WHERE module_id = module.id)
        OR EXISTS (SELECT 1 FROM public.module_quiz_attempts WHERE module_id = module.id));

    IF referenced_count > 1 THEN
      RAISE EXCEPTION 'Multiple saved module identities for %', duplicate_title.title;
    END IF;
    IF keeper IS NULL THEN
      SELECT id INTO keeper
      FROM public.leadership_modules
      WHERE title = duplicate_title.title
      ORDER BY created_at, id
      LIMIT 1;
    END IF;
    DELETE FROM public.leadership_modules
    WHERE title = duplicate_title.title AND id <> keeper;
  END LOOP;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS leadership_modules_unique_title
  ON public.leadership_modules (title);

-- Leadership Academy progress is counted from persisted completed module rows.
-- The quiz RPC keeps attempt, progress, and badge writes in one transaction.

CREATE OR REPLACE FUNCTION public.fn_sync_aspirant_module_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected_user_id UUID;
BEGIN
  affected_user_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;

  UPDATE public.aspirant_profiles
  SET modules_completed = (
    SELECT count(*)::INTEGER
    FROM public.module_progress
    WHERE user_id = affected_user_id AND completed = TRUE
  )
  WHERE user_id = affected_user_id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_aspirant_module_count ON public.module_progress;
CREATE TRIGGER trg_sync_aspirant_module_count
AFTER INSERT OR UPDATE OF completed OR DELETE ON public.module_progress
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_aspirant_module_count();

UPDATE public.aspirant_profiles AS profiles
SET modules_completed = (
  SELECT count(*)::INTEGER
  FROM public.module_progress AS progress
  WHERE progress.user_id = profiles.user_id AND progress.completed = TRUE
);

CREATE OR REPLACE FUNCTION public.record_academy_quiz_result(
  p_user_id UUID,
  p_module_id UUID,
  p_score_percentage INTEGER,
  p_passed BOOLEAN,
  p_answers_summary JSONB,
  p_award_badge BOOLEAN
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_attempt_number INTEGER;
BEGIN
  IF p_score_percentage < 0 OR p_score_percentage > 100 THEN
    RAISE EXCEPTION 'INVALID_QUIZ_SCORE';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::TEXT || ':' || p_module_id::TEXT, 0));

  SELECT COALESCE(MAX(attempt_number), 0) + 1 INTO next_attempt_number
  FROM public.module_quiz_attempts
  WHERE user_id = p_user_id AND module_id = p_module_id;

  INSERT INTO public.module_quiz_attempts (
    user_id, module_id, score_percentage, passed, answers_summary, attempt_number
  ) VALUES (
    p_user_id, p_module_id, p_score_percentage, p_passed,
    COALESCE(p_answers_summary, '[]'::JSONB), next_attempt_number
  );

  INSERT INTO public.module_progress (user_id, module_id, quiz_score)
  VALUES (p_user_id, p_module_id, p_score_percentage)
  ON CONFLICT (user_id, module_id)
  DO UPDATE SET quiz_score = EXCLUDED.quiz_score;

  IF p_passed AND p_award_badge THEN
    INSERT INTO public.civic_badges (user_id, badge_type, earned_at)
    VALUES (p_user_id, 'election_scholar', NOW())
    ON CONFLICT (user_id, badge_type) DO NOTHING;
  END IF;

  RETURN next_attempt_number;
END;
$$;

REVOKE ALL ON FUNCTION public.record_academy_quiz_result(UUID, UUID, INTEGER, BOOLEAN, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_academy_quiz_result(UUID, UUID, INTEGER, BOOLEAN, JSONB, BOOLEAN) TO service_role;

COMMIT;
