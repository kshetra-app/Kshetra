import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('profile updates preserve server-managed eligibility and moderation', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE TABLE public.user_profiles (
        user_id integer PRIMARY KEY,
        display_name text NOT NULL,
        role text NOT NULL DEFAULT 'citizen',
        verification_status text NOT NULL DEFAULT 'unverified',
        is_suspended boolean NOT NULL DEFAULT false,
        suspended_until timestamptz,
        suspension_reason text
      );
      GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated, service_role;
    `);
    await db.exec(await readFile(
      new URL('../supabase/migrations/181_protect_server_managed_profile_roles.sql', import.meta.url),
      'utf8',
    ));

    await db.exec("SET ROLE authenticated; INSERT INTO public.user_profiles (user_id, display_name) VALUES (1, 'New member')");
    await db.exec("UPDATE public.user_profiles SET display_name = 'Updated member' WHERE user_id = 1");
    await assert.rejects(
      db.exec("INSERT INTO public.user_profiles (user_id, display_name, role) VALUES (2, 'Another member', 'journalist')"),
      { code: '42501' },
    );
    await assert.rejects(
      db.exec("UPDATE public.user_profiles SET verification_status = 'verified' WHERE user_id = 1"),
      { code: '42501' },
    );

    await db.exec("SET ROLE service_role; UPDATE public.user_profiles SET role = 'journalist', verification_status = 'verified', is_suspended = true WHERE user_id = 1");
    await db.exec("SET ROLE authenticated; UPDATE public.user_profiles SET role = 'journalist' WHERE user_id = 1");
    await assert.rejects(
      db.exec('UPDATE public.user_profiles SET is_suspended = false WHERE user_id = 1'),
      { code: '42501' },
    );
    const { rows } = await db.query(
      'SELECT display_name, role, verification_status, is_suspended FROM public.user_profiles WHERE user_id = 1',
    );
    assert.deepEqual(rows, [{
      display_name: 'Updated member',
      role: 'journalist',
      verification_status: 'verified',
      is_suspended: true,
    }]);
  } finally {
    await db.close();
  }
});
