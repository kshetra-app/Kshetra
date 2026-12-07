import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('personal media enforces audience, blocks, version conflicts and expiry in PostgreSQL', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE SCHEMA storage;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
        $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS
        $$ SELECT string_to_array($1, '/') $$;
      CREATE TABLE auth.users (id uuid PRIMARY KEY);
      CREATE TABLE storage.buckets (
        id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
      );
      CREATE TABLE storage.objects (bucket_id text, name text, created_at timestamptz NOT NULL DEFAULT now());
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
      GRANT SELECT ON storage.objects TO anon, authenticated;
      CREATE POLICY preexisting_storage_read ON storage.objects FOR SELECT USING (true);
      CREATE TABLE public.user_profiles (
        user_id uuid PRIMARY KEY REFERENCES auth.users(id), display_name text, is_suspended boolean DEFAULT false,
        role text DEFAULT 'citizen', avatar_url text, updated_at timestamptz DEFAULT now()
      );
      CREATE TABLE public.creator_kyc_records (user_id uuid PRIMARY KEY, status text);
      CREATE TABLE public.user_follows (follower_id uuid, followed_id uuid);
      CREATE TABLE public.conversations (participant_one uuid, participant_two uuid, status text);
      CREATE TABLE public.blocked_users (blocker_id uuid, blocked_id uuid);
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/178_personal_page_media.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/179_personal_media_retention.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/180_personal_media_video.sql', import.meta.url), 'utf8'));

    const [owner, friend, stranger, pending] = Array.from({ length: 4 }, () => randomUUID());
    for (const [id, label] of [[owner, 'Owner'], [friend, 'Connected member'], [stranger, 'Stranger'], [pending, 'Pending chat']]) {
      await db.query('INSERT INTO auth.users (id) VALUES ($1)', [id]);
      await db.query('INSERT INTO public.user_profiles (user_id, display_name) VALUES ($1, $2)', [id, label]);
    }
    await db.query("INSERT INTO public.conversations VALUES ($1, $2, 'accepted'), ($1, $3, 'pending')", [owner, friend, pending]);
    await db.query('INSERT INTO public.user_follows VALUES ($1, $2)', [stranger, owner]);
    const photoPath = `${owner}/photo/${randomUUID()}.jpg`;
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('personal-media', $1)", [photoPath]);
    const read = async (viewer) =>
      (await db.query('SELECT * FROM public.read_personal_page_media($1, $2)', [owner, viewer])).rows;
    const publish = (kind, audience, options = {}) => db.query(
      'SELECT public.write_personal_page_media($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [owner, kind, 'publish', options.expected ?? null, options.version ?? randomUUID(),
        kind === 'photo' ? photoPath : null, kind === 'status' ? 'A short update' : null,
        audience, options.selected ?? [], options.url ?? null],
    );

    await assert.rejects(publish('status', 'everyone'), /Verify your contributor/);
    await db.query("INSERT INTO public.creator_kyc_records VALUES ($1, 'verified')", [owner]);
    const statusVersion = randomUUID();
    await publish('status', 'connections', { version: statusVersion });
    assert.equal((await read(null)).length, 0);
    assert.equal((await read(stranger)).length, 0, 'one-way follow does not qualify');
    assert.equal((await read(pending)).length, 0, 'pending chat does not qualify');
    assert.equal((await read(friend))[0].body, 'A short update');
    assert.equal((await read(friend))[0].selected_ids, null);
    await assert.rejects(publish('status', 'everyone'), /Reload and try again/);

    await db.query('INSERT INTO public.user_follows VALUES ($1, $2)', [owner, stranger]);
    assert.equal((await read(stranger))[0].body, 'A short update', 'mutual follow qualifies');
    const publicPhoto = randomUUID();
    const photoUrl = 'https://poligram.example/avatar';
    await publish('photo', 'everyone', { version: publicPhoto, url: photoUrl });
    assert.equal((await read(null))[0].object_path, photoPath);
    assert.equal((await db.query('SELECT avatar_url FROM public.user_profiles WHERE user_id = $1', [owner])).rows[0].avatar_url, photoUrl);

    const photoVersion = randomUUID();
    await publish('photo', 'selected', { version: photoVersion, expected: publicPhoto, selected: [friend] });
    assert.equal((await read(null)).length, 0);
    assert.equal((await read(stranger)).some((item) => item.kind === 'photo'), false);
    assert.equal((await read(friend)).some((item) => item.kind === 'photo'), true);
    assert.equal((await db.query('SELECT avatar_url FROM public.user_profiles WHERE user_id = $1', [owner])).rows[0].avatar_url, null);
    await assert.rejects(publish('photo', 'selected', { expected: photoVersion, selected: [pending] }), /Invalid personal media/);

    await db.exec('SET ROLE authenticated');
    assert.equal((await db.query('SELECT * FROM storage.objects')).rows.length, 0);
    await assert.rejects(db.query('SELECT * FROM public.read_personal_page_media($1, $2)', [owner, owner]), /permission denied/);
    await db.exec('RESET ROLE');

    await db.query('INSERT INTO public.blocked_users VALUES ($1, $2)', [friend, owner]);
    assert.equal((await read(friend)).length, 0, 'block works in either direction');
    await db.query("UPDATE public.personal_page_media SET published_at = now() - interval '25 hours' WHERE kind = 'status'");
    assert.equal((await read(stranger)).length, 0, 'expired status is never returned to another member');
    assert.equal((await read(owner)).length, 2, 'owner retains the version for safe replacement');
    assert.deepEqual((await db.query('SELECT id FROM public.list_personal_media_connections($1, $2, 0)', [owner, 'strang'])).rows, [{ id: stranger }]);

    const abandoned = `${owner}/status/${randomUUID()}.png`;
    await db.query("INSERT INTO storage.objects (bucket_id, name, created_at) VALUES ('personal-media', $1, now() - interval '25 hours')", [abandoned]);
    await db.query("UPDATE storage.objects SET created_at = now() - interval '25 hours' WHERE name = $1", [photoPath]);
    await publish('photo', 'only_me', { expected: photoVersion });
    await assert.rejects(db.query(
      'SELECT public.write_personal_page_media($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [owner, 'status', 'publish', statusVersion, randomUUID(), abandoned, null, 'everyone', [], null],
    ), /Choose the image again/);
    await db.query("UPDATE public.personal_page_media SET published_at = now() - interval '49 hours' WHERE kind = 'status'");
    assert.deepEqual((await db.query('SELECT * FROM public.prune_expired_personal_media()')).rows, [{ object_path: abandoned }]);
    assert.equal((await read(owner)).length, 1, 'cleanup prunes expired status and keeps the current photo');
    const base = `${owner}/status/${randomUUID()}`;
    const clip = `${base}.play.mp4`;
    const cover = `${base}.cover.jpg`;
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('personal-media', $1)", [clip]);
    const newVideoVersion = randomUUID();
    const saveVideo = (path) => db.query(
      'SELECT public.write_personal_page_media($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [owner, 'status', 'publish', null, newVideoVersion, path, null, 'connections', [], null],
    );
    await assert.rejects(saveVideo(clip), /Invalid personal media/, 'a video has to have a generated cover');
    await db.query("INSERT INTO storage.objects (bucket_id, name) VALUES ('personal-media', $1), ('personal-media', $2)", [cover, `${base}.mp4`]);
    await assert.rejects(saveVideo(`${base}.mp4`), /Invalid personal media/, 'the original is not directly published');
    await saveVideo(clip);
    assert.equal((await read(stranger))[0].object_path, clip);
    await db.query("UPDATE storage.objects SET created_at = now() - interval '25 hours' WHERE name IN ($1, $2, $3)",
      [clip, cover, `${base}.mp4`]);
    const reclaimed = (await db.query('SELECT * FROM public.prune_expired_personal_media()')).rows.map((row) => row.object_path);
    assert.deepEqual(reclaimed.sort(), [abandoned, `${base}.mp4`].sort(), 'retain the video and its current cover');
  } finally {
    await db.close();
  }
});
