BEGIN;

-- The API validates the caller and resolves canonical geometry before it
-- requests a calculation. Protect that entry point in the Data API as well.
REVOKE EXECUTE ON FUNCTION
  public.fn_spatial_calculate_overlap(geometry, geometry, boolean, integer),
  public.fn_spatial_boundary_diff(geometry, geometry, double precision),
  public.fn_spatial_detect_anomalies(text, geometry, text, double precision, double precision)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.fn_spatial_calculate_overlap(geometry, geometry, boolean, integer),
  public.fn_spatial_boundary_diff(geometry, geometry, double precision),
  public.fn_spatial_detect_anomalies(text, geometry, text, double precision, double precision)
TO service_role;

COMMIT;
