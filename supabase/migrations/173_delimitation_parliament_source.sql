BEGIN;

INSERT INTO public.data_sources (
  id, name, publisher, authority_level, canonical_url, retrieval_method, refresh_frequency
)
VALUES (
  'sansad_delimitation_2026_bills', 'November 2026 delimitation bills',
  'Parliament of India', 'statutory', 'https://sansad.in/ls/legislation/bills',
  'json', '15 minutes during special sittings, otherwise 6 hours'
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
