import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { sendApiError } from '../lib/replyHelper';
import { isProductionLikeRuntime } from '../lib/runtimeEnvironment';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { resolveAuthenticatedUser } from '../lib/userAuth';
import { checkContentModeration } from '../services/contentModeration';
import {
  PERSONAL_MEDIA_BUCKET,
  personalVideoCover,
  preparePersonalVideo,
} from '../services/personalVideo';

const base = '/api/v1/users';
const bucket = PERSONAL_MEDIA_BUCKET;
const uuid = { type: 'string', format: 'uuid' };
const kinds = ['photo', 'status'] as const;
const audiences = ['everyone', 'connections', 'selected', 'only_me'] as const;
type Kind = (typeof kinds)[number];
type Audience = (typeof audiences)[number];
type MediaRow = {
  kind: Kind;
  version: string;
  object_path: string | null;
  body: string | null;
  audience: Audience | null;
  selected_ids: string[] | null;
  expires_at: string | null;
};
type Change = {
  expectedVersion?: string | null;
  path?: string | null;
  text?: string | null;
  audience: Audience;
  selectedIds?: string[];
};

const ownerParams = {
  type: 'object',
  required: ['id'],
  properties: { id: uuid },
};

function mediaPath(id: string, kind: Kind, version: string) {
  return `${base}/${id}/personal-media/${kind}/${version}`;
}

function publicOrigin() {
  const configured =
    process.env.PUBLIC_API_ORIGIN ||
    (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`);
  if (!configured) return null;
  try {
    const url = new URL(configured);
    return url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname)
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

function responseHeaders(reply: FastifyReply) {
  return reply.header('Cache-Control', 'private, no-store').header('Vary', 'Authorization');
}

function unavailable(reply: FastifyReply, request: FastifyRequest) {
  return sendApiError(
    reply,
    request,
    503,
    'Service Unavailable',
    'Profile media could not be loaded or saved.',
  );
}

function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'image/png';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP')
    return 'image/webp';
  return null;
}

function toClient(owner: string, row: MediaRow) {
  const active = !row.expires_at || Date.parse(row.expires_at) > Date.now();
  const url = mediaPath(owner, row.kind, row.version);
  return {
    version: row.version,
    image: active && row.object_path ? url : null,
    video: active && row.object_path?.endsWith('.play.mp4') ? `${url}.mp4` : null,
    text: active ? row.body : null,
    expiresAt: row.expires_at,
    active,
    ...(row.audience ? { audience: row.audience, selectedIds: row.selected_ids ?? [] } : {}),
  };
}

async function readMedia(owner: string, viewer: string | null) {
  return supabase.rpc('read_personal_page_media', { p_owner: owner, p_viewer: viewer });
}

// Current clients never send credentials to a legacy avatar host. Delete an old,
// publicly served file only when the canonical URL proves it belongs to this user.
async function legacyAvatarPath(owner: string) {
  const { data, error } = await supabase
    .from('user_profiles')
    .select('avatar_url')
    .eq('user_id', owner)
    .maybeSingle();
  if (error) throw error;
  if (!data?.avatar_url) return;
  const prefix = supabase.storage.from('avatars').getPublicUrl(`${owner}/`).data.publicUrl;
  if (!data.avatar_url.startsWith(prefix)) return;
  const name = data.avatar_url.slice(prefix.length);
  if (!/^[\da-f-]{36}\.(jpg|png|webp)$/i.test(name)) return;
  return `${owner}/${name}`;
}

export async function personalMediaRoutes(app: FastifyInstance) {
  if (isProductionLikeRuntime()) {
    let timer: ReturnType<typeof setInterval> | undefined;
    let sweeping = false;
    const sweep = async () => {
      if (sweeping || !isSupabaseConfigured) return;
      sweeping = true;
      try {
        const { data, error } = await supabase.rpc('prune_expired_personal_media');
        if (error) throw error;
        const paths = ((data ?? []) as { object_path: string }[]).map((row) => row.object_path);
        if (paths.length) {
          const removed = await supabase.storage.from(bucket).remove(paths);
          if (removed.error) throw removed.error;
        }
      } catch {
        app.log.warn('Personal media cleanup did not finish. It will retry.');
      } finally {
        sweeping = false;
      }
    };
    app.addHook('onReady', async () => {
      void sweep();
      timer = setInterval(() => void sweep(), 15 * 60 * 1000);
      timer.unref();
    });
    app.addHook('onClose', async () => clearInterval(timer));
  }
  app.get<{ Params: { id: string } }>(
    `${base}/:id/personal-media`,
    {
      schema: { params: ownerParams },
    },
    async (request, reply) => {
      responseHeaders(reply);
      if (!isSupabaseConfigured) return unavailable(reply, request);
      const actor = request.headers.authorization
        ? await resolveAuthenticatedUser(request, reply)
        : null;
      if (request.headers.authorization && !actor) return;
      const owner = request.params.id;
      const { data, error } = await readMedia(owner, actor?.userId ?? null);
      if (error) return unavailable(reply, request);
      const rows = (data ?? []) as MediaRow[];
      const photo = rows.find((row) => row.kind === 'photo');
      const status = rows.find((row) => row.kind === 'status');
      return {
        photo: photo ? toClient(owner, photo) : null,
        status: status ? toClient(owner, status) : null,
      };
    },
  );

  app.get<{ Params: { id: string; kind: Kind; version: string } }>(
    `${base}/:id/personal-media/:kind/:version`,
    {
      schema: {
        params: {
          type: 'object',
          required: ['id', 'kind', 'version'],
          properties: {
            id: uuid,
            kind: { enum: kinds },
            version: { type: 'string', pattern: '^[a-fA-F0-9-]{36}(\\.mp4)?$' },
          },
        },
      },
    },
    async (request, reply) => {
      responseHeaders(reply);
      if (!isSupabaseConfigured) return unavailable(reply, request);
      const actor = request.headers.authorization
        ? await resolveAuthenticatedUser(request, reply)
        : null;
      if (request.headers.authorization && !actor) return;
      const { id, kind, version } = request.params;
      const videoRequest = version.endsWith('.mp4');
      const key = videoRequest ? version.slice(0, -4) : version;
      const { data, error } = await readMedia(id, actor?.userId ?? null);
      if (error) return unavailable(reply, request);
      const item = ((data ?? []) as MediaRow[]).find(
        (row) => row.kind === kind && row.version === key,
      );
      if (!item?.object_path || (item.expires_at && Date.parse(item.expires_at) <= Date.now())) {
        return reply.code(404).send();
      }
      const isVideo = item.object_path.endsWith('.play.mp4');
      if (videoRequest) {
        if (!isVideo) return reply.code(404).send();
        const range = request.headers.range;
        if (range && !/^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/.test(range))
          return reply.code(416).send();
        const signed = await supabase.storage.from(bucket).createSignedUrl(item.object_path, 30);
        if (signed.error || !signed.data?.signedUrl) return unavailable(reply, request);
        try {
          const upstream = await fetch(signed.data.signedUrl, {
            headers: range ? { Range: range } : undefined,
            redirect: 'error',
            signal: AbortSignal.timeout(25_000),
          });
          if (upstream.status === 416) {
            const contentRange = upstream.headers.get('content-range');
            if (contentRange) reply.header('Content-Range', contentRange);
            return reply.code(416).send();
          }
          if (!upstream.ok || !upstream.body) return unavailable(reply, request);
          for (const name of ['content-range', 'content-length']) {
            const value = upstream.headers.get(name);
            if (value) reply.header(name, value);
          }
          return reply
            .header('Accept-Ranges', 'bytes')
            .header('X-Content-Type-Options', 'nosniff')
            .code(upstream.status)
            .type('video/mp4')
            .send(Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]));
        } catch {
          return unavailable(reply, request);
        }
      }
      const media = await supabase.storage
        .from(bucket)
        .download(isVideo ? personalVideoCover(item.object_path) : item.object_path);
      if (media.error || !media.data || media.data.size > 5 * 1024 * 1024)
        return reply.code(404).send();
      const bytes = Buffer.from(await media.data.arrayBuffer());
      const mime = imageType(bytes);
      if (!mime) return reply.code(404).send();
      return reply.header('X-Content-Type-Options', 'nosniff').type(mime).send(bytes);
    },
  );

  app.get<{ Querystring: { q?: string; offset?: number } }>(
    `${base}/me/personal-media-connections`,
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            q: { type: 'string', maxLength: 80 },
            offset: { type: 'integer', minimum: 0, maximum: 2000 },
          },
        },
      },
    },
    async (request, reply) => {
      responseHeaders(reply);
      if (!isSupabaseConfigured) return unavailable(reply, request);
      const actor = await resolveAuthenticatedUser(request, reply);
      if (!actor) return;
      const offset = request.query.offset ?? 0;
      const { data, error } = await supabase.rpc('list_personal_media_connections', {
        p_owner: actor.userId,
        p_query: request.query.q?.trim() || '',
        p_offset: offset,
      });
      if (error) return unavailable(reply, request);
      const rows = data ?? [];
      return {
        people: rows.slice(0, 25),
        next: rows.length > 25 && offset < 2000 ? offset + 25 : null,
      };
    },
  );

  const ownPath = `${base}/me/personal-media/:kind`;
  const ownParams = { type: 'object', required: ['kind'], properties: { kind: { enum: kinds } } };
  app.put<{ Params: { kind: Kind }; Body: Change }>(
    ownPath,
    {
      schema: {
        params: ownParams,
        body: {
          type: 'object',
          required: ['audience'],
          properties: {
            expectedVersion: { anyOf: [uuid, { type: 'null' }] },
            path: { type: ['string', 'null'], maxLength: 110 },
            text: { type: ['string', 'null'], maxLength: 280 },
            audience: { enum: audiences },
            selectedIds: { type: 'array', maxItems: 25, uniqueItems: true, items: uuid },
          },
        },
      },
    },
    async (request, reply) => {
      responseHeaders(reply);
      if (!isSupabaseConfigured) return unavailable(reply, request);
      const actor = await resolveAuthenticatedUser(request, reply);
      if (!actor) return;
      const { kind } = request.params;
      const body = request.body;
      const version = randomUUID();
      const owner = actor.userId;
      const origin = kind === 'photo' && body.audience === 'everyone' ? publicOrigin() : null;
      if (kind === 'photo' && body.audience === 'everyone' && !origin)
        return unavailable(reply, request);
      if (
        body.path &&
        !new RegExp(`^${owner}/${kind}/[0-9a-f-]{36}\\.(jpg|png|webp|mp4)$`).test(body.path)
      ) {
        return sendApiError(
          reply,
          request,
          400,
          'Bad Request',
          'Choose media uploaded for this update.',
        );
      }
      const { data: previous, error: loadError } = await readMedia(owner, owner);
      if (loadError) return unavailable(reply, request);
      const before = ((previous ?? []) as MediaRow[]).find((row) => row.kind === kind);
      if ((before?.version ?? null) !== (body.expectedVersion ?? null)) {
        return sendApiError(reply, request, 409, 'Conflict', 'Reload the update before saving.');
      }
      let path = body.path === undefined ? (before?.object_path ?? null) : body.path;
      const text = body.text?.trim() || null;
      if (kind === 'status' && text) {
        try {
          if ((await checkContentModeration(text)).flagged) {
            return sendApiError(
              reply,
              request,
              422,
              'Status needs changes',
              'Review your status text before publishing.',
              {
                code: 'CONTENT_MODERATION_REJECTED',
              },
            );
          }
        } catch {
          return unavailable(reply, request);
        }
      }
      if (body.path?.endsWith('.mp4')) {
        try {
          path = await preparePersonalVideo(body.path, kind);
        } catch {
          return unavailable(reply, request);
        }
        if (!path)
          return sendApiError(
            reply,
            request,
            422,
            'Unprocessable Content',
            'Choose a supported short video within the size and duration limits.',
            { code: 'INVALID_PERSONAL_VIDEO' },
          );
      } else if (body.path) {
        const file = await supabase.storage.from(bucket).download(body.path);
        if (
          file.error ||
          !file.data ||
          file.data.size > 5 * 1024 * 1024 ||
          !imageType(Buffer.from(await file.data.arrayBuffer()))
        ) {
          return sendApiError(
            reply,
            request,
            400,
            'Bad Request',
            'Choose a valid JPEG, PNG, or WebP image.',
          );
        }
      }
      let oldLegacyPath: string | undefined;
      if (kind === 'photo' && !before) {
        try {
          oldLegacyPath = await legacyAvatarPath(owner);
        } catch {
          return unavailable(reply, request);
        }
      }
      const { error } = await supabase.rpc('write_personal_page_media', {
        p_owner: owner,
        p_kind: kind,
        p_action: 'publish',
        p_expected: body.expectedVersion ?? null,
        p_version: version,
        p_path: path ?? null,
        p_body: text,
        p_audience: body.audience,
        p_selected: body.selectedIds ?? [],
        p_public_avatar_url: origin ? origin + mediaPath(owner, 'photo', version) : null,
      });
      if (error) {
        const status =
          error.code === '42501'
            ? 403
            : error.code === '40001'
              ? 409
              : error.code === '22023'
                ? 400
                : 503;
        return sendApiError(
          reply,
          request,
          status,
          'Could not save update',
          status === 503 ? 'Profile media could not be saved.' : error.message,
          status === 403 ? { code: 'CONTRIBUTOR_VERIFICATION_REQUIRED' } : undefined,
        );
      }
      if (oldLegacyPath) {
        const removed = await supabase.storage.from('avatars').remove([oldLegacyPath]);
        if (removed.error) request.log.warn({ owner }, 'Could not reclaim legacy profile photo');
      }
      return { version };
    },
  );

  app.delete<{ Params: { kind: Kind }; Querystring: { version?: string } }>(
    ownPath,
    {
      schema: { params: ownParams, querystring: { type: 'object', properties: { version: uuid } } },
    },
    async (request, reply) => {
      responseHeaders(reply);
      if (!isSupabaseConfigured) return unavailable(reply, request);
      const actor = await resolveAuthenticatedUser(request, reply);
      if (!actor) return;
      const owner = actor.userId;
      const { kind } = request.params;
      if (kind === 'photo' && !request.query.version) {
        try {
          const path = await legacyAvatarPath(owner);
          if (path && (await supabase.storage.from('avatars').remove([path])).error)
            return unavailable(reply, request);
        } catch {
          return unavailable(reply, request);
        }
      }
      const { error } = await supabase.rpc('write_personal_page_media', {
        p_owner: owner,
        p_kind: kind,
        p_action: 'remove',
        p_expected: request.query.version ?? null,
        p_version: null,
        p_path: null,
        p_body: null,
        p_audience: null,
        p_selected: [],
        p_public_avatar_url: null,
      });
      if (error) {
        return error.code === '40001'
          ? sendApiError(reply, request, 409, 'Conflict', 'Reload the update before removing it.')
          : unavailable(reply, request);
      }
      return reply.code(204).send();
    },
  );
}
