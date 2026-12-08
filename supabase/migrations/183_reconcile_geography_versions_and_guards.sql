BEGIN;

SET LOCAL lock_timeout = '5s';

-- Restore the district version anchors from the existing sourced districts.
-- The two additional districts use their own recorded dataset source.
INSERT INTO public.district_versions (
  district_id, version_code, name, name_te, headquarters, lgd_code,
  census_code_2011, valid_from, is_current, primary_dataset_version_id
)
SELECT
  district.id, district.code || '-V1', district.name, district.name_te,
  district.headquarters, district.lgd_code, district.census_code_2011,
  CASE WHEN district.name IN ('Mulugu', 'Narayanpet') THEN DATE '2019-02-17'
       ELSE DATE '2016-10-11' END,
  true, district.primary_dataset_version_id
FROM public.districts AS district
WHERE district.state_code = 'TS'
  AND district.current_version_id IS NULL
  AND district.primary_dataset_version_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.district_versions AS version WHERE version.district_id = district.id
  )
ON CONFLICT (version_code) DO NOTHING;

UPDATE public.districts AS district
SET current_version_id = version.id, valid_from = version.valid_from, is_current = true
FROM public.district_versions AS version
WHERE district.state_code = 'TS'
  AND district.current_version_id IS NULL
  AND version.district_id = district.id
  AND version.is_current;

-- Match the public reservation vocabulary in both environments.
ALTER TABLE public.parliamentary_constituencies
  DROP CONSTRAINT IF EXISTS parliamentary_constituencies_reservation_check,
  ADD CONSTRAINT parliamentary_constituencies_reservation_check
    CHECK (reservation IN ('general', 'sc', 'st'));

-- The statutory order remains a dependency of public constituencies and their
-- dated versions. Reject deleting it while either references it.
DO $guard$
DECLARE
  target_table text;
  constraint_name text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'constituencies', 'constituency_versions',
    'parliamentary_constituencies', 'parliamentary_constituency_versions'
  ] LOOP
    constraint_name := target_table || '_delimitation_regime_id_fkey';
    EXECUTE format(
      'ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I, ADD CONSTRAINT %I
       FOREIGN KEY (delimitation_regime_id) REFERENCES public.delimitation_regimes(id) ON DELETE RESTRICT',
      target_table, constraint_name, constraint_name
    );
  END LOOP;
END
$guard$;

NOTIFY pgrst, 'reload schema';
COMMIT;
