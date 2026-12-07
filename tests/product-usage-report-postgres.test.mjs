import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('the forward migration reports observed usage from one private event store', async () => {
  const db = new PGlite();
  try {
    await db.exec(
      'CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;',
    );
    const path = new URL(
      '../supabase/migrations/177_reconcile_product_usage_reporting.sql',
      import.meta.url,
    );
    const migration = await readFile(path, 'utf8');
    await db.exec(migration);
    const {
      rows: [empty],
    } = await db.query('SELECT public.get_product_usage_report(7) AS report');
    assert.equal(empty.report.coverageStart, null);
    assert.equal(empty.report.daily.length, 7);
    assert.ok(empty.report.daily.every((day) => day.events === null));

    await db.exec(`
      INSERT INTO public.universal_analytics_events
        (event_name, user_id, anonymous_id, session_id, screen, app_version, timestamp, metadata)
      VALUES
        ('screen_viewed', 'member', 'anon_one', 'session_one', '/news', '1', now(), '{"consentVersion":1}'),
        ('screen_viewed', 'member', 'anon_two', 'session_two', '/news', '1', now(), '{"consentVersion":1}'),
        ('screen_viewed', NULL, 'anon_one', 'session_three', '/news', '1', now(), '{"consentVersion":1}'),
        ('app_session_started', 'member', 'anon_one', 'session_one', '/', '1', now(), '{"consentVersion":1}'),
        ('screen_viewed', NULL, 'anon_old', 'session_old', '/explore', '1', now() - interval '14 days', '{"consentVersion":1}'),
        ('screen_viewed', NULL, 'anon_future', 'session_future', '/live', '1', now() + interval '1 day', '{"consentVersion":1}'),
        ('screen_viewed', NULL, 'anon_legacy', 'session_legacy', '/community', '1', now(), '{}');
    `);
    await db.exec(migration);
    const {
      rows: [recent],
    } = await db.query('SELECT public.get_product_usage_report(7) AS report');
    assert.equal(recent.report.observedEvents, 4);
    assert.equal(recent.report.observedActors, 2);
    assert.equal(recent.report.observedSessions, 3);
    assert.equal(recent.report.screenViews, 3);
    assert.equal(recent.report.timeZone, 'Asia/Kolkata');
    assert.deepEqual(recent.report.screens, [{ screen: '/news', views: 3, actors: 2 }]);
    assert.equal(recent.report.daily.at(-1).actors, 2);
    const {
      rows: [month],
    } = await db.query('SELECT public.get_product_usage_report(30) AS report');
    assert.equal(month.report.observedEvents, 5);
    assert.equal(month.report.daily[0].events, null);

    const {
      rows: [privacy],
    } = await db.query(`
      SELECT has_table_privilege('authenticated', 'public.universal_analytics_events', 'SELECT') AS raw,
        has_function_privilege('anon', 'public.get_product_usage_report(integer)', 'EXECUTE') AS public_report,
        has_function_privilege('service_role', 'public.get_product_usage_report(integer)', 'EXECUTE') AS service_report
    `);
    assert.deepEqual(privacy, { raw: false, public_report: false, service_report: true });
  } finally {
    await db.close();
  }
});
