-- The Suryapet district's 2019 administrative list identifies these full mandals.
-- Use canonical mandal IDs already loaded in both environments.
BEGIN;

INSERT INTO public.dataset_versions
  (id, dataset_id, version_tag, effective_from, record_count, default_status, metadata)
VALUES (
  'suryapet_district_constituency_mandals_20191205',
  'ts_mandal_ac_mappings',
  'suryapet_district_20191205',
  DATE '2019-12-05',
  17,
  'OFFICIAL',
  jsonb_build_object('source_url', 'https://suryapet.telangana.gov.in/constituencies/')
)
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  affected integer;
BEGIN
  WITH source_rows(ac_no, mandal_id) AS (
    VALUES
      (89, 'TS-MDL-4665'), (89, 'TS-MDL-4666'), (89, 'TS-MDL-4669'), (89, 'TS-MDL-6301'),
      (89, 'TS-MDL-4670'), (89, 'TS-MDL-6303'), (89, 'TS-MDL-4671'),
      (90, 'TS-MDL-4640'), (90, 'TS-MDL-4641'), (90, 'TS-MDL-4642'), (90, 'TS-MDL-4667'),
      (90, 'TS-MDL-6302'), (90, 'TS-MDL-4668'),
      (91, 'TS-MDL-4622'), (91, 'TS-MDL-4638'), (91, 'TS-MDL-4639'), (91, 'TS-MDL-4643')
  )
  INSERT INTO public.mandal_constituency_map
    (mandal_id, constituency_id, constituency_internal_id, overlap_type, primary_dataset_version_id)
  SELECT m.id, c.id, c.internal_id, 'full', 'suryapet_district_constituency_mandals_20191205'
  FROM source_rows s
  JOIN public.constituencies c ON c.id = 'TS-AC-' || s.ac_no AND c.state_code = 'TS' AND c.ac_no = s.ac_no
  JOIN public.mandals m ON m.id = s.mandal_id
  WHERE c.internal_id IS NOT NULL
  ON CONFLICT (mandal_id, constituency_id) DO UPDATE
    SET constituency_internal_id = EXCLUDED.constituency_internal_id
    WHERE mandal_constituency_map.primary_dataset_version_id = EXCLUDED.primary_dataset_version_id
      AND mandal_constituency_map.overlap_type = EXCLUDED.overlap_type;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 17 THEN
    RAISE EXCEPTION 'Expected 17 verified existing or new Suryapet mandal associations, got %', affected;
  END IF;
END $$;

COMMIT;
