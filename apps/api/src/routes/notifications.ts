import { isProductionLikeRuntime } from '../lib/runtimeEnvironment';
import type { FastifyInstance } from 'fastify';
import { sendApiError } from '../lib/replyHelper';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { resolveAuthenticatedUser, assertActingUserMatch } from '../lib/userAuth';
import {
  TRIGGER_CONFIG,
  expoPushTokenPattern,
  type NotificationTrigger,
  type NotificationPayload,
} from '../services/notifications';

const isProductionRuntime = isProductionLikeRuntime();

// Reusable schemas for notification operations
const registerTokenSchema = {
  body: {
    type: 'object',
    required: ['token', 'platform'],
    properties: {
      token: { type: 'string', minLength: 1, maxLength: 256 },
      platform: { type: 'string', enum: ['ios', 'android', 'web'] },
      deviceName: { type: 'string', maxLength: 128 },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            userId: { type: 'string' },
            token: { type: 'string' },
            platform: { type: 'string' },
            deviceName: { type: ['string', 'null'] },
          },
          required: ['userId', 'token', 'platform'],
        },
      },
      required: ['success', 'data'],
    },
  },
};

const sendNotificationSchema = {
  body: {
    type: 'object',
    required: ['userId', 'trigger', 'title', 'body'],
    properties: {
      userId: { type: 'string', minLength: 1 },
      trigger: { type: 'string', minLength: 1 },
      title: { type: 'string', minLength: 1 },
      body: { type: 'string', minLength: 1 },
      data: { type: 'object' },
      sourcePostId: { type: 'string' },
      sourceCommentId: { type: 'string' },
      sourceIssueId: { type: 'string' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            userId: { type: 'string' },
            trigger: { type: 'string' },
            dispatched: { type: 'boolean' },
          },
          required: ['userId', 'trigger', 'dispatched'],
        },
      },
      required: ['success', 'data'],
    },
  },
};

const getPreferencesSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              trigger: { type: 'string' },
              label: { type: 'string' },
              description: { type: 'string' },
              pushEnabled: { type: 'boolean' },
              inAppEnabled: { type: 'boolean' },
            },
            required: ['trigger', 'label', 'description', 'pushEnabled', 'inAppEnabled'],
          },
        },
      },
      required: ['success', 'data'],
    },
  },
};

const updatePreferencesSchema = {
  body: {
    type: 'object',
    required: ['trigger', 'pushEnabled', 'inAppEnabled'],
    properties: {
      trigger: { type: 'string', minLength: 1 },
      pushEnabled: { type: 'boolean' },
      inAppEnabled: { type: 'boolean' },
    },
  },
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'object',
          properties: {
            trigger: { type: 'string' },
            pushEnabled: { type: 'boolean' },
            inAppEnabled: { type: 'boolean' },
          },
          required: ['trigger', 'pushEnabled', 'inAppEnabled'],
        },
      },
      required: ['success', 'data'],
    },
  },
};

const getTriggersSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        data: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              trigger: { type: 'string' },
              label: { type: 'string' },
              description: { type: 'string' },
              defaultPush: { type: 'boolean' },
              defaultInApp: { type: 'boolean' },
            },
            required: ['trigger', 'label', 'description'],
          },
        },
      },
      required: ['success', 'data'],
    },
  },
};

/**
 * Notification API Routes
 *
 * POST /api/v1/notifications/register-token   — Register/update the signed-in member's device
 * POST /api/v1/notifications/send             — Send a notification (service-to-service)
 * GET  /api/v1/notifications/preferences      — Get user notification preferences
 * PUT  /api/v1/notifications/preferences      — Update user notification preferences
 * GET  /api/v1/notifications/triggers         — List available trigger types
 */
export async function notificationRoutes(app: FastifyInstance) {
  // 1. Register push token
  app.post<{
    Body: { token: string; platform: 'ios' | 'android' | 'web'; deviceName?: string };
  }>(
    '/api/v1/notifications/register-token',
    {
      schema: registerTokenSchema,
    },
    async (request, reply) => {
      const auth = await resolveAuthenticatedUser(request, reply);
      if (!auth) return;
      const userId = auth.userId;

      const { token, platform, deviceName } = request.body;
      if (!expoPushTokenPattern.test(token)) {
        return sendApiError(reply, request, 400, 'Bad Request', 'Invalid Expo push token', {
          code: 'INVALID_PUSH_TOKEN',
        });
      }
      if (isProductionRuntime) {
        const saved = isSupabaseConfigured
          ? await supabase.rpc('register_poligram_push_token', {
              p_user_id: userId,
              p_token: token,
              p_platform: platform,
              p_device_name: deviceName ?? null,
            })
          : null;
        if (!saved || saved.error) {
          request.log.warn({ code: saved?.error?.code }, 'Push token registration failed');
          return sendApiError(
            reply,
            request,
            503,
            'Service Unavailable',
            'Push token storage is unavailable',
            {
              code: 'NOTIFICATION_STORAGE_UNAVAILABLE',
            },
          );
        }
      }

      return reply.send({
        success: true,
        data: {
          userId,
          token: token.slice(0, 20) + '...', // Don't echo full token
          platform,
          deviceName: deviceName ?? null,
        },
      });
    },
  );

  app.post<{ Body: { token: string } }>(
    '/api/v1/notifications/unregister-token',
    {
      schema: {
        body: {
          type: 'object',
          required: ['token'],
          properties: { token: { type: 'string', minLength: 1, maxLength: 256 } },
          additionalProperties: false,
        },
      },
    },
    async (request, reply) => {
      const auth = await resolveAuthenticatedUser(request, reply);
      if (!auth) return;
      if (!isProductionRuntime) return reply.send({ success: true });
      const result = isSupabaseConfigured
        ? await supabase
            .from('push_tokens')
            .update({ is_active: false })
            .eq('user_id', auth.userId)
            .eq('token', request.body.token)
        : null;
      if (!result || result.error) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Push token storage is unavailable',
          {
            code: 'NOTIFICATION_STORAGE_UNAVAILABLE',
          },
        );
      }
      return reply.send({ success: true });
    },
  );

  // 2. Send notification (internal / service-to-service)
  app.post<{
    Body: NotificationPayload;
  }>(
    '/api/v1/notifications/send',
    {
      schema: sendNotificationSchema,
    },
    async (request, reply) => {
      if (isProductionRuntime) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Push delivery provider is not connected',
          { code: 'NOTIFICATION_PROVIDER_UNAVAILABLE' },
        );
      }
      const apiKey = request.headers['x-api-key'] as string;
      if (!apiKey) {
        return sendApiError(reply, request, 401, 'Unauthorized', 'API key required', {
          code: 'UNAUTHORIZED',
        });
      }

      const payload = request.body;

      app.log.info({ userId: payload.userId, trigger: payload.trigger }, 'Notification dispatched');

      return reply.send({
        success: true,
        data: {
          userId: payload.userId,
          trigger: payload.trigger,
          dispatched: true,
        },
      });
    },
  );

  // 3. Get notification preferences
  app.get(
    '/api/v1/notifications/preferences',
    {
      schema: getPreferencesSchema,
    },
    async (request, reply) => {
      if (isProductionRuntime) {
        const auth = await resolveAuthenticatedUser(request, reply);
        if (!auth) return;
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Notification preference storage is not connected',
          { code: 'NOTIFICATION_STORAGE_UNAVAILABLE' },
        );
      }
      const userId = request.headers['x-user-id'] as string;
      if (!userId) {
        return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
          code: 'UNAUTHORIZED',
        });
      }

      const defaults = Object.entries(TRIGGER_CONFIG).map(([trigger, config]) => ({
        trigger,
        label: config.label,
        description: config.description,
        pushEnabled: config.defaultPush,
        inAppEnabled: config.defaultInApp,
      }));

      return reply.send({ success: true, data: defaults });
    },
  );

  // 4. Update notification preferences
  app.put<{
    Body: { trigger: NotificationTrigger; pushEnabled: boolean; inAppEnabled: boolean };
  }>(
    '/api/v1/notifications/preferences',
    {
      schema: updatePreferencesSchema,
    },
    async (request, reply) => {
      if (isProductionRuntime) {
        const auth = await resolveAuthenticatedUser(request, reply);
        if (!auth) return;
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Notification preference storage is not connected',
          { code: 'NOTIFICATION_STORAGE_UNAVAILABLE' },
        );
      }
      const userId = request.headers['x-user-id'] as string;
      if (!userId) {
        return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
          code: 'UNAUTHORIZED',
        });
      }

      const { trigger, pushEnabled, inAppEnabled } = request.body;
      app.log.info({ userId, trigger, pushEnabled, inAppEnabled }, 'Preference updated');

      return reply.send({
        success: true,
        data: { trigger, pushEnabled, inAppEnabled },
      });
    },
  );

  // 5. List trigger types (public)
  app.get(
    '/api/v1/notifications/triggers',
    {
      schema: getTriggersSchema,
    },
    async (_request, reply) => {
      const triggers = Object.entries(TRIGGER_CONFIG).map(([key, config]) => ({
        trigger: key,
        ...config,
      }));
      return reply.send({ success: true, data: triggers });
    },
  );

  // 6. Mark notification(s) as read (Strangler Migration — Class B)
  app.patch<{
    Body: { notificationId?: string; all?: boolean; clear?: boolean; userId?: string };
  }>(
    '/api/v1/notifications/read',
    {
      schema: {
        body: {
          type: 'object',
          properties: {
            notificationId: { type: 'string' },
            all: { type: 'boolean' },
            clear: { type: 'boolean' },
            userId: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await resolveAuthenticatedUser(request, reply);
      if (!auth) return;

      if (!assertActingUserMatch(reply, request, auth.userId, request.body?.userId, 'userId')) {
        return;
      }

      const userId = auth.userId;
      const { notificationId, all, clear } = request.body || {};
      if ((!all && !notificationId) || (all && notificationId) || (clear && !all)) {
        return sendApiError(reply, request, 400, 'Bad Request', 'Choose one notification or all');
      }
      app.log.info({ userId, notificationId, all }, 'Marking notification(s) as read');

      if (!isSupabaseConfigured) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Database service is not configured',
          {
            code: 'SERVICE_UNAVAILABLE',
          },
        );
      }

      try {
        let query = supabase
          .from('notification_log')
          .update(
            clear
              ? { read: true, cleared_at: new Date().toISOString() }
              : { read: true, read_at: new Date().toISOString() },
          )
          .eq('user_id', userId)
          .is('cleared_at', null);
        if (!clear) query = query.eq('read', false);
        if (notificationId && !all) {
          query = query.eq('id', notificationId);
        }
        const { error } = await query;
        if (error) {
          app.log.error(
            { err: error.message, userId, notificationId },
            'Failed to mark notification read in DB',
          );
          return sendApiError(
            reply,
            request,
            500,
            'Internal Server Error',
            'Database error updating notifications',
            {
              code: 'DATABASE_ERROR',
            },
          );
        }
      } catch (err: any) {
        app.log.error(
          { err: err?.message, userId, notificationId },
          'Exception marking notification read in DB',
        );
        return sendApiError(
          reply,
          request,
          500,
          'Internal Server Error',
          'Database error updating notifications',
          {
            code: 'DATABASE_ERROR',
          },
        );
      }

      return reply.send({
        success: true,
        data: {
          userId,
          notificationId: notificationId || null,
          markedAll: !!all,
          readAt: new Date().toISOString(),
        },
      });
    },
  );
}
