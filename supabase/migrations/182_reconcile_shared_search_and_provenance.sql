BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
SET LOCAL search_path=public,extensions;
-- Use one national source for the national delimitation anchor. Preserve the verification status of the datasets.
UPDATE public.delimitation_regimes
SET dataset_version_id='eci_national_ac_2008_v1'
WHERE id='eci_delimitation_2008' AND (dataset_version_id IS NULL OR dataset_version_id='eci_ts_ac_2008_v1')
  AND EXISTS (SELECT FROM public.dataset_versions WHERE id='eci_national_ac_2008_v1' AND default_status='VERIFIED');
UPDATE public.state_versions
SET primary_dataset_version_id='mha_ts_2014_v1'
WHERE state_code='TS' AND version_code='TS-STATE-2014' AND primary_dataset_version_id IS NULL;
DO $checks$
BEGIN
  IF NOT EXISTS (
    SELECT FROM public.delimitation_regimes WHERE id='eci_delimitation_2008'
    AND dataset_version_id='eci_national_ac_2008_v1'
  ) OR NOT EXISTS (
    SELECT FROM public.state_versions WHERE state_code='TS' AND version_code='TS-STATE-2014'
    AND primary_dataset_version_id='mha_ts_2014_v1'
  ) THEN RAISE EXCEPTION 'Canonical source references did not reconcile'; END IF;
END
$checks$;
ALTER TABLE public.data_sources
  ALTER COLUMN authority_level DROP DEFAULT,
  ALTER COLUMN retrieval_method DROP DEFAULT,
  ALTER COLUMN retrieval_method DROP NOT NULL,
  ALTER COLUMN refresh_frequency DROP DEFAULT,
  ALTER COLUMN refresh_frequency DROP NOT NULL;
ALTER TABLE public.dataset_versions
  ALTER COLUMN record_count DROP DEFAULT,
  ALTER COLUMN record_count DROP NOT NULL;
ALTER TABLE public.datasets ALTER COLUMN source_id SET NOT NULL;
ALTER TABLE public.provenance_records ALTER COLUMN dataset_version_id SET NOT NULL;
ALTER TABLE public.states ALTER COLUMN valid_from DROP DEFAULT;
ALTER TABLE public.delimitation_regimes
  ALTER COLUMN legal_status DROP DEFAULT,
  ALTER COLUMN is_active SET DEFAULT false,
  ALTER COLUMN metadata DROP NOT NULL,
  ALTER COLUMN dataset_version_id SET NOT NULL;
ALTER TABLE public.state_versions ALTER COLUMN primary_dataset_version_id SET NOT NULL;
ALTER TABLE public.districts ALTER COLUMN primary_dataset_version_id SET NOT NULL;
ALTER TABLE public.district_versions ALTER COLUMN primary_dataset_version_id SET NOT NULL;
ALTER TABLE public.constituency_versions
  ALTER COLUMN canonical_code SET NOT NULL,
  ALTER COLUMN delimitation_regime_id SET NOT NULL,
  ALTER COLUMN primary_dataset_version_id SET NOT NULL;
ALTER TABLE public.parliamentary_constituencies ALTER COLUMN primary_dataset_version_id SET NOT NULL;
ALTER TABLE public.parliamentary_constituency_versions
  ALTER COLUMN delimitation_regime_id SET NOT NULL,
  ALTER COLUMN primary_dataset_version_id SET NOT NULL;
-- ============================================================
-- Migration 036: Foundation and Grants Repair
-- Remediates DEF-013: Syntax error 0A000 in global_search RPC
-- ============================================================

-- In PostgreSQL, an ORDER BY clause cannot directly terminate a series of
-- UNION ALL subqueries without enclosing the unified set in an outer SELECT.
-- This migration replaces global_search with the properly parenthesized query.

CREATE OR REPLACE FUNCTION global_search(
  p_query TEXT,
  p_state_code TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
  entity_type TEXT,
  entity_id TEXT,
  title TEXT,
  subtitle TEXT,
  relevance REAL
) AS $$
DECLARE
  tsq tsquery;
BEGIN
  tsq := plainto_tsquery('english', p_query);

  RETURN QUERY
  SELECT
    search_results.entity_type,
    search_results.entity_id,
    search_results.title,
    search_results.subtitle,
    search_results.relevance
  FROM (
    -- Constituencies
    SELECT
      'constituency'::TEXT AS entity_type,
      c.id AS entity_id,
      c.name AS title,
      (c.district || ' Â· AC#' || c.ac_no) AS subtitle,
      ts_rank(c.fts, tsq) AS relevance
    FROM constituencies c
    WHERE c.fts @@ tsq AND (p_state_code IS NULL OR c.state_code = p_state_code)

    UNION ALL

    -- Civic issues
    SELECT
      'issue'::TEXT AS entity_type,
      ci.id::TEXT AS entity_id,
      ci.title AS title,
      (ci.category || ' Â· ' || ci.status) AS subtitle,
      ts_rank(ci.fts, tsq) AS relevance
    FROM civic_issues ci
    WHERE ci.fts @@ tsq AND (p_state_code IS NULL OR ci.state_code = p_state_code)

    UNION ALL

    -- Headlines
    SELECT
      'headline'::TEXT AS entity_type,
      h.id::TEXT AS entity_id,
      h.title AS title,
      h.source_name AS subtitle,
      ts_rank(h.fts, tsq) AS relevance
    FROM headlines h
    WHERE h.fts @@ tsq AND (p_state_code IS NULL OR h.state_code = p_state_code)

    UNION ALL

    -- Legislator profiles
    SELECT
      'legislator'::TEXT AS entity_type,
      lp.id AS entity_id,
      lp.display_name AS title,
      (lp.current_party || ' Â· ' || lp.constituency_name) AS subtitle,
      CASE
        WHEN lp.display_name ILIKE '%' || p_query || '%' THEN 1.0
        WHEN lp.full_name ILIKE '%' || p_query || '%' THEN 0.9
        WHEN lp.constituency_name ILIKE '%' || p_query || '%' THEN 0.7
        ELSE 0.3
      END::REAL AS relevance
    FROM legislator_profiles lp
    WHERE (
      lp.display_name ILIKE '%' || p_query || '%'
      OR lp.full_name ILIKE '%' || p_query || '%'
      OR lp.constituency_name ILIKE '%' || p_query || '%'
      OR lp.current_party ILIKE '%' || p_query || '%'
    )
    AND (p_state_code IS NULL OR lp.state_code = p_state_code)
  ) search_results
  ORDER BY search_results.relevance DESC
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;


ALTER FUNCTION public.global_search(text,text,integer) SET search_path=public,pg_temp;
REVOKE EXECUTE ON FUNCTION public.global_search(text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.global_search(text,text,integer) TO anon,authenticated,service_role;

REVOKE ALL ON FUNCTION
  public.resolve_party_report_code(text,text,date,text),
  public.enforce_dm_request_on_message(), public.fn_sync_aspirant_module_count(),
  public.require_post_rereview(), public.require_published_post_for_interaction(), public.sync_edited_poll_question(),
  public.prevent_dataset_version_mutation(), public.prevent_evidence_mutation(), public.prevent_provenance_mutation(),
  public.check_status_transition_invariant(), public.check_version_status_transition_invariant(),
  public.fn_guard_mandal_current_version(), public.fn_guard_mandal_version_retirement(),
  public.fn_prevent_entity_geometry_mutation(), public.fn_validate_entity_geometry_lineage()
FROM PUBLIC, anon, authenticated;

DO $checks$
BEGIN
  IF has_function_privilege('anon','public.resolve_party_report_code(text,text,date,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.enforce_dm_request_on_message()','EXECUTE')
    OR has_function_privilege('authenticated','public.prevent_evidence_mutation()','EXECUTE')
    OR NOT has_function_privilege('anon','public.global_search(text,text,integer)','EXECUTE')
  THEN RAISE EXCEPTION 'Source and search function ACLs are incorrect'; END IF;
END
$checks$;
NOTIFY pgrst, 'reload schema';
COMMIT;
