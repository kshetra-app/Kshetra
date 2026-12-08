BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, extensions, pg_temp;

-- Match the widths declared in the canonical geography migration. Rely on
-- ALTER TYPE's assignment conversion as a second check against truncation.
DO $widths$
DECLARE
  target record;
  current_type text;
BEGIN
  FOR target IN
    SELECT * FROM (VALUES
      ('delimitation_regimes', 'id', 50),
      ('delimitation_regimes', 'authority', 100),
      ('delimitation_regimes', 'legal_status', 50),
      ('constituencies', 'delimitation_regime_id', 50),
      ('constituency_versions', 'delimitation_regime_id', 50),
      ('parliamentary_constituencies', 'delimitation_regime_id', 50),
      ('parliamentary_constituency_versions', 'delimitation_regime_id', 50)
    ) AS widths(table_name, column_name, max_length)
  LOOP
    SELECT format_type(attribute.atttypid, attribute.atttypmod)
    INTO current_type
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = format('public.%I', target.table_name)::regclass
      AND attribute.attname = target.column_name AND NOT attribute.attisdropped;

    IF current_type = 'text' THEN
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I TYPE varchar(%s)',
        target.table_name, target.column_name, target.max_length
      );
    ELSIF current_type IS DISTINCT FROM format('character varying(%s)', target.max_length) THEN
      RAISE EXCEPTION 'Unexpected type for %.%: %', target.table_name, target.column_name, current_type;
    END IF;
  END LOOP;
END
$widths$;

-- These columns are absent from the canonical definitions. Verify that every
-- value equals the original empty default while holding the table lock.
DO $metadata$
DECLARE
  target_table text;
  has_data boolean;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'datasets', 'evidence_records', 'state_versions', 'district_versions',
    'constituency_versions', 'parliamentary_constituency_versions'
  ] LOOP
    IF EXISTS (
      SELECT FROM pg_attribute
      WHERE attrelid = format('public.%I', target_table)::regclass
        AND attname = 'metadata' AND NOT attisdropped
    ) THEN
      EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE', target_table);
      EXECUTE format(
        'SELECT EXISTS (SELECT FROM public.%I WHERE metadata IS DISTINCT FROM $1)', target_table
      ) INTO has_data USING '{}'::jsonb;

      IF has_data THEN
        RAISE EXCEPTION 'Legacy metadata in % is populated', target_table;
      END IF;

      EXECUTE format('ALTER TABLE public.%I DROP COLUMN metadata RESTRICT', target_table);
    END IF;
  END LOOP;
END
$metadata$;

-- Rename the existing constraints in place so their backing indexes and
-- referenced rows remain in use.
DO $names$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT * FROM (VALUES
      ('state_versions', 'state_versions_version_code_key', 'uq_state_versions_code'),
      ('district_versions', 'district_versions_version_code_key', 'uq_district_versions_code'),
      ('dataset_versions', 'uq_dataset_version', 'dataset_versions_dataset_id_version_tag_key'),
      ('dataset_versions', 'dataset_versions_verification_evidence_id_fkey', 'fk_dataset_versions_evidence'),
      ('record_provenance_linkages', 'uq_record_provenance', 'record_provenance_linkages_domain_table_domain_record_id_pr_key')
    ) AS names(table_name, older_name, canonical_name)
  LOOP
    IF EXISTS (
      SELECT FROM pg_constraint
      WHERE conrelid = format('public.%I', target.table_name)::regclass AND conname = target.older_name
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I',
        target.table_name, target.older_name, target.canonical_name
      );
    END IF;

    IF NOT EXISTS (
      SELECT FROM pg_constraint
      WHERE conrelid = format('public.%I', target.table_name)::regclass
        AND conname = target.canonical_name AND convalidated
    ) THEN
      RAISE EXCEPTION 'Missing validated constraint %.%', target.table_name, target.canonical_name;
    END IF;
  END LOOP;
END
$names$;

-- Use the canonical unbounded end for open-ended versions.
DO $ranges$
DECLARE
  target record;
  current_definition text;
BEGIN
  FOR target IN
    SELECT * FROM (VALUES
      ('state_versions', 'uq_state_versions_no_overlap', 'state_code'),
      ('constituency_versions', 'uq_constituency_versions_no_overlap', 'constituency_internal_id'),
      ('parliamentary_constituency_versions', 'uq_pc_versions_no_overlap', 'pc_id')
    ) AS ranges(table_name, constraint_name, id_column)
  LOOP
    SELECT pg_get_constraintdef(oid) INTO current_definition
    FROM pg_constraint
    WHERE conrelid = format('public.%I', target.table_name)::regclass
      AND conname = target.constraint_name AND contype = 'x' AND convalidated;

    IF current_definition IS NULL THEN
      RAISE EXCEPTION 'Missing validated exclusion constraint %.%', target.table_name, target.constraint_name;
    ELSIF current_definition LIKE '%COALESCE(valid_to,%' THEN
      EXECUTE format(
        'ALTER TABLE public.%I DROP CONSTRAINT %I, ADD CONSTRAINT %I
          EXCLUDE USING gist (%I WITH =, daterange(valid_from, valid_to, ''[)'') WITH &&)',
        target.table_name, target.constraint_name, target.constraint_name, target.id_column
      );
    END IF;
  END LOOP;
END
$ranges$;

-- Restore the current-record guards and history lookup indexes from 041.
CREATE UNIQUE INDEX IF NOT EXISTS uq_state_versions_single_current
  ON public.state_versions(state_code) WHERE is_current = true;
CREATE UNIQUE INDEX IF NOT EXISTS uq_district_versions_single_current
  ON public.district_versions(district_id) WHERE is_current = true;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pc_versions_single_current
  ON public.parliamentary_constituency_versions(pc_id) WHERE is_current = true;
CREATE UNIQUE INDEX IF NOT EXISTS uq_constituency_versions_single_current
  ON public.constituency_versions(constituency_internal_id) WHERE is_current = true;

CREATE INDEX IF NOT EXISTS idx_delim_regimes_status ON public.delimitation_regimes(legal_status);
CREATE INDEX IF NOT EXISTS idx_delim_regimes_effective ON public.delimitation_regimes(effective_from, effective_to);
CREATE INDEX IF NOT EXISTS idx_district_versions_id ON public.district_versions(district_id);
CREATE INDEX IF NOT EXISTS idx_pc_versions_id ON public.parliamentary_constituency_versions(pc_id);
CREATE INDEX IF NOT EXISTS idx_pc_versions_regime ON public.parliamentary_constituency_versions(delimitation_regime_id);
CREATE INDEX IF NOT EXISTS idx_constituency_versions_internal_id ON public.constituency_versions(constituency_internal_id);
CREATE INDEX IF NOT EXISTS idx_constituency_versions_regime ON public.constituency_versions(delimitation_regime_id);

-- The unique indexes provide the same lookups as these older partial indexes.
DROP INDEX IF EXISTS public.idx_district_versions_current;
DROP INDEX IF EXISTS public.idx_pc_versions_current;
DROP INDEX IF EXISTS public.idx_constituency_versions_current;

NOTIFY pgrst, 'reload schema';
COMMIT;
