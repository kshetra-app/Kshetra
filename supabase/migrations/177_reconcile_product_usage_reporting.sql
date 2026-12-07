-- Reconcile only the analytics store from 080. Operational and finance metrics
-- have separate dependencies and retain their own availability.
BEGIN;

CREATE TABLE IF NOT EXISTS public.universal_analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name text NOT NULL,
  user_id text,
  anonymous_id text NOT NULL,
  session_id text NOT NULL,
  timestamp timestamptz NOT NULL DEFAULT now(),
  screen text NOT NULL,
  geography jsonb NOT NULL DEFAULT '{}'::jsonb,
  entity jsonb NOT NULL DEFAULT '{}'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  app_version text NOT NULL,
  ingested_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.universal_analytics_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.universal_analytics_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.universal_analytics_events TO service_role;

CREATE INDEX IF NOT EXISTS idx_analytics_dashboard_timestamp
  ON public.universal_analytics_events (timestamp DESC);

CREATE OR REPLACE FUNCTION public.get_product_usage_report(p_days integer)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH bounds AS (
    SELECT
      (now() AT TIME ZONE 'Asia/Kolkata')::date AS today,
      LEAST(GREATEST(COALESCE(p_days, 30), 1), 90) AS days
  ),
  coverage AS (
    SELECT min(timestamp) AS first_event FROM public.universal_analytics_events
    WHERE timestamp <= now() AND metadata @> '{"consentVersion":1}'::jsonb
  ),
  window_events AS MATERIALIZED (
    SELECT event_name, screen, session_id,
      CASE WHEN NULLIF(user_id, '') IS NULL THEN 'guest:' || anonymous_id
        ELSE 'account:' || user_id END AS actor,
      (timestamp AT TIME ZONE 'Asia/Kolkata')::date AS local_day
    FROM public.universal_analytics_events
    CROSS JOIN bounds
    WHERE timestamp >= ((today - days + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')
      AND timestamp <= now()
      AND metadata @> '{"consentVersion":1}'::jsonb
  ),
  totals AS (
    SELECT count(*) AS events, count(DISTINCT actor) AS actors,
      count(DISTINCT session_id) AS sessions,
      count(*) FILTER (WHERE event_name = 'screen_viewed') AS screen_views
    FROM window_events
  ),
  per_day AS (
    SELECT local_day, count(*) AS events, count(DISTINCT actor) AS actors
    FROM window_events GROUP BY local_day
  ),
  daily_rows AS (
    SELECT b.today - offset_day AS local_day, d.events, d.actors,
      (c.first_event AT TIME ZONE 'Asia/Kolkata')::date <= b.today - offset_day AS observed
    FROM bounds b CROSS JOIN coverage c
    CROSS JOIN LATERAL generate_series(0, b.days - 1) AS offsets(offset_day)
    LEFT JOIN per_day d ON d.local_day = b.today - offset_day
  ),
  screens AS (
    SELECT screen, count(*) AS views, count(DISTINCT actor) AS actors
    FROM window_events WHERE event_name = 'screen_viewed'
    GROUP BY screen ORDER BY views DESC, screen LIMIT 60
  ),
  breakdown AS (
    SELECT event_name, count(*) AS events
    FROM window_events GROUP BY event_name ORDER BY events DESC, event_name LIMIT 40
  )
  SELECT jsonb_build_object(
    'generatedAt', now(),
    'coverageStart', coverage.first_event,
    'fromDate', bounds.today - bounds.days + 1,
    'throughDate', bounds.today,
    'timeZone', 'Asia/Kolkata',
    'observedEvents', totals.events,
    'observedActors', totals.actors,
    'observedSessions', totals.sessions,
    'screenViews', totals.screen_views,
    'daily', (
      SELECT jsonb_agg(jsonb_build_object(
        'date', local_day,
        'events', CASE WHEN observed THEN COALESCE(events, 0) END,
        'actors', CASE WHEN observed THEN COALESCE(actors, 0) END
      ) ORDER BY local_day) FROM daily_rows
    ),
    'screens', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('screen', screen, 'views', views, 'actors', actors)
        ORDER BY views DESC, screen), '[]'::jsonb) FROM screens
    ),
    'events', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('event', event_name, 'count', events)
        ORDER BY events DESC, event_name), '[]'::jsonb) FROM breakdown
    )
  )
  FROM bounds CROSS JOIN totals CROSS JOIN coverage;
$$;

REVOKE ALL ON FUNCTION public.get_product_usage_report(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_product_usage_report(integer) TO service_role;

COMMIT;
