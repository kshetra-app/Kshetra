BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Restore the existing geography history and hierarchy lookup paths.
CREATE INDEX IF NOT EXISTS idx_cdt_constituency ON public.constituency_district_timeline(constituency_internal_id);
CREATE INDEX IF NOT EXISTS idx_cdt_current ON public.constituency_district_timeline(constituency_internal_id)
  WHERE is_current = true;
CREATE INDEX IF NOT EXISTS idx_cdt_district ON public.constituency_district_timeline(district_id);
CREATE INDEX IF NOT EXISTS idx_districts_current_ver ON public.districts(current_version_id);
CREATE INDEX IF NOT EXISTS idx_districts_primary_version ON public.districts(primary_dataset_version_id);
CREATE INDEX IF NOT EXISTS idx_districts_state_code ON public.districts(state_code);
CREATE INDEX IF NOT EXISTS idx_mandals_district_id ON public.mandals(district_id);
CREATE INDEX IF NOT EXISTS idx_mandals_primary_version ON public.mandals(primary_dataset_version_id);
CREATE INDEX IF NOT EXISTS idx_mcm_constituency_internal ON public.mandal_constituency_map(constituency_internal_id);
CREATE INDEX IF NOT EXISTS idx_mcm_primary_version ON public.mandal_constituency_map(primary_dataset_version_id);
CREATE INDEX IF NOT EXISTS idx_states_current_ver ON public.states(current_version_id);
CREATE INDEX IF NOT EXISTS idx_states_primary_version ON public.states(primary_dataset_version_id);

-- Existing unique keys cover these lookups in each environment.
DROP INDEX IF EXISTS public.idx_districts_code;
DROP INDEX IF EXISTS public.idx_districts_lgd_code;
DROP INDEX IF EXISTS public.idx_states_internal_id;

-- Use the same predicate for the one-current-primary rule.
DROP INDEX public.uq_cdt_single_current_primary;
CREATE UNIQUE INDEX uq_cdt_single_current_primary
  ON public.constituency_district_timeline(constituency_internal_id)
  WHERE is_current AND overlap_type = 'primary';

COMMIT;
