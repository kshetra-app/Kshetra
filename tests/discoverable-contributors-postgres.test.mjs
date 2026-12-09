import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('People browsing prioritizes public contributors and preserves opt-in, blocks and literal name matching', async () => {
  const db = new PGlite();
  const member = (number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
        'SELECT nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
      CREATE TABLE user_profiles (user_id uuid PRIMARY KEY, display_name text, avatar_url text,
        role text, verification_status text, people_search_enabled boolean, is_suspended boolean);
      CREATE TABLE blocked_users (blocker_id uuid, blocked_id uuid);
      CREATE TABLE posts (author_id uuid, publisher_page_id uuid, parent_id uuid, is_deleted boolean, review_status text);
      CREATE TABLE political_shorts (uploaded_by uuid, publisher_page_id uuid, status text, video_url text);
      CREATE TABLE live_events (reporter_id text, affiliation_id uuid, active_brand_kit_id uuid,
        visibility_mode text, buffer_state text, status text, raw_recording_url text, retention_expiry timestamptz);
      INSERT INTO user_profiles VALUES
        ('${member(1)}', 'Viewer', null, 'citizen', 'verified', true, false),
        ('${member(2)}', 'Preetham Mallineni', null, 'politician', 'verified', true, false),
        ('${member(3)}', 'Vindyavasini', null, 'journalist', 'verified', true, false),
        ('${member(4)}', 'A opted-out author', null, 'citizen', 'verified', false, false),
        ('${member(5)}', 'Another author', null, 'aspirant', 'verified', true, false),
        ('${member(6)}', 'Archived member', null, 'official', 'verified', true, true),
        ('${member(7)}', 'A reader', null, 'activist', 'unverified', true, false),
        ('${member(8)}', 'Will block viewer', null, 'citizen', 'verified', true, false),
        ('${member(9)}', 'Staff of a party', null, 'party', 'verified', true, false);
      INSERT INTO posts VALUES ('${member(2)}', null, null, false, 'approved'),
        ('${member(4)}', null, null, false, 'approved'), ('${member(7)}', null, null, false, 'pending');
      INSERT INTO political_shorts VALUES ('${member(3)}', null, 'approved', 'member/short.mp4');
      INSERT INTO live_events VALUES ('${member(5)}', null, null, 'public', 'cleared', 'live', null, null);
      INSERT INTO blocked_users VALUES ('${member(8)}', '${member(1)}');
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/189_browse_discoverable_contributors.sql', import.meta.url), 'utf8'));
    await db.exec(`SET request.jwt.claim.sub = '${member(1)}'; SET ROLE authenticated`);

    async function lookup(term) {
      const result = await db.query('SELECT display_name, role FROM search_discoverable_people($1, 0)', [term]);
      return result.rows.map(({ display_name, role }) => [display_name, role]);
    }

    assert.deepEqual(await lookup(''), [
      ['Another author', 'aspirant'], ['Preetham Mallineni', 'politician'],
      ['Vindyavasini', 'journalist'], ['A reader', 'activist'],
    ]);
    assert.deepEqual(await lookup('preetham'), [['Preetham Mallineni', 'politician']]);
    for (const term of ['viewer', 'a opted-out', 'will block', 'art%', 'p']) assert.deepEqual(await lookup(term), []);
    await db.exec('SET ROLE anon');
    await assert.rejects(() => lookup(''), { code: '42501' });
  } finally {
    await db.close();
  }
});
