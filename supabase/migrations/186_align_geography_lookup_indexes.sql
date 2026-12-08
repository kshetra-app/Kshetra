BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Preserve the allowed values and share the same check definitions.
ALTER TABLE public.constituency_versions
  DROP CONSTRAINT constituency_versions_reservation_check,
  ADD CONSTRAINT constituency_versions_reservation_check
    CHECK (reservation::text IN ('general', 'sc', 'st'));

ALTER TABLE public.parliamentary_constituency_versions
  DROP CONSTRAINT parliamentary_constituency_versions_reservation_check,
  ADD CONSTRAINT parliamentary_constituency_versions_reservation_check
    CHECK (reservation::text IN ('general', 'sc', 'st'));

ALTER TABLE public.delimitation_regimes
  DROP CONSTRAINT delimitation_regimes_legal_status_check,
  ADD CONSTRAINT delimitation_regimes_legal_status_check CHECK (legal_status::text IN (
    'HISTORICAL_LEGAL_REGIME', 'CURRENT_LEGAL_REGIME',
    'FUTURE_ANTICIPATED_REGIME', 'SCENARIO_PROPOSED_REGIME'
  ));

-- Support the same district, parliamentary, version and provenance lookups.
CREATE INDEX IF NOT EXISTS idx_constituencies_current_ver ON public.constituencies(current_version_id);
CREATE INDEX IF NOT EXISTS idx_constituencies_district_id ON public.constituencies(district_id);
CREATE INDEX IF NOT EXISTS idx_constituencies_pc_id ON public.constituencies(parliamentary_constituency_id);
CREATE INDEX IF NOT EXISTS idx_constituencies_primary_version ON public.constituencies(primary_dataset_version_id);
CREATE INDEX IF NOT EXISTS idx_pcs_current_ver ON public.parliamentary_constituencies(current_version_id);
CREATE INDEX IF NOT EXISTS idx_pcs_primary_version ON public.parliamentary_constituencies(primary_dataset_version_id);
CREATE INDEX IF NOT EXISTS idx_pcs_state_code ON public.parliamentary_constituencies(state_code);

-- The unique keys already serve these lookups. Keep only their indexes.
DROP INDEX IF EXISTS public.idx_constituencies_canonical_code;
DROP INDEX IF EXISTS public.idx_constituencies_internal_id;
DROP INDEX IF EXISTS public.idx_pcs_code;
DROP INDEX IF EXISTS public.idx_pcs_number;
DROP INDEX IF EXISTS public.idx_state_versions_current;

NOTIFY pgrst, 'reload schema';
COMMIT;
