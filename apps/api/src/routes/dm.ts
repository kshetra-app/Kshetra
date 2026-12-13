import { isProductionLikeRuntime } from '../lib/runtimeEnvironment';
import type { FastifyPluginAsync, FastifyBaseLogger } from 'fastify';
import { dispatchDirectMessagePush } from '../services/notifications';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { sendApiError } from '../lib/replyHelper';
import { resolveAuthenticatedUser, assertActingUserMatch } from '../lib/userAuth';

async function notifyDirectMessage(
  logger: FastifyBaseLogger,
  recipientId: string,
  conversationId: string,
  messageId: string,
  request: boolean,
) {
  if (!isProductionRuntime()) return;
  try {
    const result = await dispatchDirectMessagePush({
      recipientId,
      conversationId,
      messageId,
      request,
    });
    if (result.failCount > 0) logger.warn({ ...result }, 'Some DM push requests were rejected');
  } catch {
    logger.warn('DM push dispatch failed');
  }
}

function isProductionRuntime(): boolean {
  return isProductionLikeRuntime();
}

function isTestMockRuntime(): boolean {
  return process.env.NODE_ENV === 'test' && !isProductionRuntime();
}

interface RateLimitBucket {
  hourTimestamp: number;
  hourlyCount: number;
  dayTimestamp: number;
  dailyStrangerCount: number;
}

const conversationIdParamSchema = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 64 },
  },
};

const createConversationSchema = {
  body: {
    type: 'object',
    required: ['recipientId'],
    additionalProperties: false,
    properties: {
      recipientId: { type: 'string', minLength: 1, maxLength: 64 },
      initialMessage: { type: 'string', minLength: 1, maxLength: 2000 },
      clientToken: { type: 'string', minLength: 1, maxLength: 128 },
    },
  },
};

const sendMessageSchema = {
  params: conversationIdParamSchema,
  body: {
    type: 'object',
    additionalProperties: false,
    properties: {
      content: { type: 'string', maxLength: 5000 },
      mediaUrl: { type: 'string', maxLength: 500 },
      mediaType: { type: 'string', enum: ['image', 'video', 'audio', 'document'] },
    },
  },
};

const blockReportSchema = {
  body: {
    type: 'object',
    required: ['targetUserId'],
    additionalProperties: false,
    properties: {
      targetUserId: { type: 'string', minLength: 1, maxLength: 64 },
      reason: { type: 'string', maxLength: 500 },
      description: { type: 'string', maxLength: 1000 },
      conversationId: { type: 'string', maxLength: 64 },
      action: { type: 'string', enum: ['block', 'report', 'both'] },
    },
  },
};

// In-memory rate limiting state per user
const RATE_LIMIT_CACHE = new Map<string, RateLimitBucket>();

/**
 * Check and increment tiered rate limits for conversation creation:
 * 1. Hard ceiling for all accounts: max 15 new conversations per hour
 * 2. Accounts < 7 days old: max 10 new stranger conversations per 24 hours
 * 3. Verified Page accounts: max 100 new stranger conversations per 24 hours
 * 4. Regular older accounts: max 40 new stranger conversations per 24 hours
 */
export function checkConversationRateLimit(
  userId: string,
  userCreatedAt: Date,
  isVerifiedPage: boolean,
  isMutualFollow: boolean,
): { allowed: boolean; error?: string; retryAfterSeconds?: number } {
  const now = Date.now();
  const ONE_HOUR = 60 * 60 * 1000;
  const ONE_DAY = 24 * 60 * 60 * 1000;

  let bucket = RATE_LIMIT_CACHE.get(userId);
  if (!bucket) {
    bucket = {
      hourTimestamp: now,
      hourlyCount: 0,
      dayTimestamp: now,
      dailyStrangerCount: 0,
    };
    RATE_LIMIT_CACHE.set(userId, bucket);
  }

  // Reset hourly window if expired
  if (now - bucket.hourTimestamp > ONE_HOUR) {
    bucket.hourTimestamp = now;
    bucket.hourlyCount = 0;
  }

  // Reset daily window if expired
  if (now - bucket.dayTimestamp > ONE_DAY) {
    bucket.dayTimestamp = now;
    bucket.dailyStrangerCount = 0;
  }

  // 1. Hard Hourly Ceiling (15/hr)
  const HOURLY_MAX = 15;
  if (bucket.hourlyCount >= HOURLY_MAX) {
    const retryAfter = Math.ceil((bucket.hourTimestamp + ONE_HOUR - now) / 1000);
    return {
      allowed: false,
      error: `Hourly conversation creation limit of ${HOURLY_MAX} reached. Please try again later.`,
      retryAfterSeconds: Math.max(1, retryAfter),
    };
  }

  // 2. Daily Stranger Limits (exempt if mutual follow)
  if (!isMutualFollow) {
    const accountAgeDays = (now - userCreatedAt.getTime()) / (1000 * 60 * 60 * 24);
    let dailyMax = 40;

    if (isVerifiedPage) {
      dailyMax = 100;
    } else if (accountAgeDays < 7) {
      dailyMax = 10;
    }

    if (bucket.dailyStrangerCount >= dailyMax) {
      const retryAfter = Math.ceil((bucket.dayTimestamp + ONE_DAY - now) / 1000);
      return {
        allowed: false,
        error: `Daily new conversation limit of ${dailyMax} reached for your account tier.`,
        retryAfterSeconds: Math.max(1, retryAfter),
      };
    }

    bucket.dailyStrangerCount += 1;
  }

  bucket.hourlyCount += 1;
  return { allowed: true };
}

export const dmRoutes: FastifyPluginAsync = async (app) => {
  /**
   * Helper: Resolve authenticated user from Bearer token or non-production x-user-id
   */
  async function resolveAuthUser(request: any): Promise<{
    userId: string;
    role?: string;
    verificationStatus?: string;
    createdAt?: Date;
  } | null> {
    let userId: string | null = null;
    const authHeader = request.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '').trim();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser(token);
      if (!error && user) {
        userId = user.id;
      }
    }

    if (!userId && !isProductionRuntime() && (request.headers['x-user-id'] as string)) {
      userId = request.headers['x-user-id'] as string;
    }

    if (!userId) return null;

    if (!isSupabaseConfigured) {
      return { userId, role: 'citizen', verificationStatus: 'unverified', createdAt: new Date() };
    }

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('role, verification_status, created_at')
      .eq('user_id', userId)
      .maybeSingle();

    return {
      userId,
      role: profile?.role ?? 'citizen',
      verificationStatus: profile?.verification_status ?? 'unverified',
      createdAt: profile?.created_at ? new Date(profile.created_at) : new Date(),
    };
  }

  /**
   * GET /api/v1/dm/unread-count
   * Returns count of unread messages where user is recipient in 'accepted' conversations
   * (Pending requests do NOT increment this badge)
   */
  app.get('/api/v1/dm/unread-count', async (request, reply) => {
    const auth = await resolveAuthUser(request);
    if (!auth) {
      return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
        code: 'UNAUTHORIZED',
      });
    }

    if (!isSupabaseConfigured) {
      return sendApiError(
        reply,
        request,
        503,
        'Service Unavailable',
        'Database service unavailable',
        {
          code: 'DATABASE_UNAVAILABLE',
        },
      );
    }

    try {
      // 1. Fetch IDs of accepted conversations for this user
      const { data: convs, error: convError } = await supabase
        .from('conversations')
        .select('id')
        .eq('status', 'accepted')
        .or(`participant_one.eq.${auth.userId},participant_two.eq.${auth.userId}`);

      if (convError) {
        throw convError;
      }
      if (!convs || convs.length === 0) {
        return reply.send({ success: true, count: 0 });
      }

      const convIds = convs.map((c) => c.id);

      // 2. Count messages in these conversations where sender != auth.userId and read_at is null
      const { count, error: countError } = await supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .in('conversation_id', convIds)
        .neq('sender_id', auth.userId)
        .is('read_at', null);

      if (countError) {
        throw countError;
      }

      return reply.send({ success: true, count: count ?? 0 });
    } catch (err: any) {
      app.log.error({ err: err?.message }, 'Failed to compute DM unread count');
      return sendApiError(
        reply,
        request,
        500,
        'Internal Server Error',
        'Failed to retrieve unread count',
        {
          code: 'DATABASE_ERROR',
        },
      );
    }
  });

  /**
   * POST /api/v1/dm/conversations
   * Start or retrieve a direct conversation between two users
   */
  app.post<{
    Body: { recipientId: string; initialMessage?: string; clientToken?: string };
  }>('/api/v1/dm/conversations', { schema: createConversationSchema }, async (request, reply) => {
    const auth = await resolveAuthUser(request);
    if (!auth) {
      return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
        code: 'UNAUTHORIZED',
      });
    }

    const { recipientId, initialMessage, clientToken } = request.body || {};
    if (!recipientId || recipientId === auth.userId) {
      return sendApiError(
        reply,
        request,
        400,
        'Bad Request',
        'Valid recipientId is required and cannot be self',
        {
          code: 'VALIDATION_ERROR',
        },
      );
    }

    if (!isSupabaseConfigured) {
      if (isTestMockRuntime()) {
        return reply.send({
          success: true,
          conversation: {
            id: `conv-${auth.userId}-${recipientId}`,
            participant_one: auth.userId,
            participant_two: recipientId,
            status: 'accepted',
            initiated_by: auth.userId,
            last_message_preview: initialMessage ?? null,
          },
        });
      }
      return sendApiError(
        reply,
        request,
        503,
        'Service Unavailable',
        'Direct messaging storage is unavailable.',
        {
          code: 'DATABASE_UNAVAILABLE',
        },
      );
    }

    // 1. Blocklist check (bidirectional)
    const { data: isBlocked, error: blocklistErr } = await supabase
      .from('blocked_users')
      .select('blocker_id')
      .or(
        `and(blocker_id.eq.${auth.userId},blocked_id.eq.${recipientId}),and(blocker_id.eq.${recipientId},blocked_id.eq.${auth.userId})`,
      )
      .maybeSingle();

    if (blocklistErr) {
      request.log.error({ err: blocklistErr }, 'Failed to check DM blocklist');
      return sendApiError(
        reply,
        request,
        503,
        'Service Unavailable',
        'Direct messaging safety checks are temporarily unavailable.',
        {
          code: 'DM_SAFETY_CHECK_UNAVAILABLE',
        },
      );
    }

    if (isBlocked) {
      return sendApiError(
        reply,
        request,
        403,
        'Forbidden',
        'Direct messaging is unavailable between these accounts.',
        { code: 'USER_BLOCKED' },
      );
    }

    // Order participants deterministically to satisfy UNIQUE constraint
    const [p1, p2] = [auth.userId, recipientId].sort();

    // Check if conversation already exists
    const { data: existing, error: existingErr } = await supabase
      .from('conversations')
      .select('*')
      .eq('participant_one', p1)
      .eq('participant_two', p2)
      .maybeSingle();

    if (existingErr) {
      request.log.error({ err: existingErr }, 'Failed to check for an existing DM conversation');
      return sendApiError(
        reply,
        request,
        503,
        'Service Unavailable',
        'Direct messaging is temporarily unavailable.',
        {
          code: 'DATABASE_UNAVAILABLE',
        },
      );
    }

    if (existing) {
      return reply.send({ success: true, conversation: existing });
    }

    // 2. Check follow relationship: does recipient follow sender?
    const { data: followRel, error: followErr } = await supabase
      .from('user_follows')
      .select('id')
      .eq('follower_id', recipientId)
      .eq('followed_id', auth.userId)
      .maybeSingle();

    if (followErr) {
      request.log.error({ err: followErr }, 'Failed to check DM follow relationship');
      return sendApiError(
        reply,
        request,
        503,
        'Service Unavailable',
        'Direct messaging is temporarily unavailable.',
        {
          code: 'DATABASE_UNAVAILABLE',
        },
      );
    }

    const isMutualFollow = !!followRel;

    // 3. Enforce Tiered Rate Limits (Ticket 3.5)
    const isVerifiedPage =
      ['politician', 'party', 'journalist'].includes(auth.role || '') &&
      auth.verificationStatus === 'verified';

    const rateCheck = checkConversationRateLimit(
      auth.userId,
      auth.createdAt || new Date(),
      isVerifiedPage,
      isMutualFollow,
    );

    if (!rateCheck.allowed) {
      if (rateCheck.retryAfterSeconds) {
        reply.header('Retry-After', rateCheck.retryAfterSeconds);
      }
      return sendApiError(
        reply,
        request,
        429,
        'Too Many Requests',
        rateCheck.error || 'Rate limit exceeded',
        {
          code: 'RATE_LIMIT_EXCEEDED',
          details: [{ path: 'rate_limit', message: `Retry after ${rateCheck.retryAfterSeconds}s` }],
        },
      );
    }

    // Status: if recipient follows sender, accepted; otherwise pending (lands in Requests)
    const initialStatus = isMutualFollow ? 'accepted' : 'pending';

    const normalizedInitialMessage = initialMessage?.trim() || null;
    const { data: creationResult, error: createErr } = await supabase.rpc(
      'create_dm_conversation_with_initial_message',
      {
        p_participant_one: p1,
        p_participant_two: p2,
        p_initiated_by: auth.userId,
        p_status: initialStatus,
        p_initial_message: normalizedInitialMessage,
        p_client_token: normalizedInitialMessage ? (clientToken ?? null) : null,
      },
    );

    if (createErr) {
      if (isTestMockRuntime()) {
        const fallbackPreview = normalizedInitialMessage
          ? normalizedInitialMessage.slice(0, 100)
          : null;
        return reply.status(201).send({
          success: true,
          conversation: {
            id: `conv-${p1}-${p2}`,
            participant_one: p1,
            participant_two: p2,
            status: initialStatus,
            initiated_by: auth.userId,
            last_message_preview: fallbackPreview,
          },
        });
      }

      request.log.error({ err: createErr }, 'Atomic DM conversation creation failed');
      if (createErr.code === '42883' || createErr.code === 'PGRST202') {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Direct messaging storage needs its latest database migration.',
          {
            code: 'DM_ATOMIC_CREATE_UNAVAILABLE',
          },
        );
      }
      if (createErr.message?.toLowerCase().includes('blocked')) {
        return sendApiError(
          reply,
          request,
          403,
          'Forbidden',
          'Direct messaging is unavailable between these accounts.',
          {
            code: 'USER_BLOCKED',
          },
        );
      }
      if (createErr.code === 'P4111' || createErr.code === 'P4112') {
        return sendApiError(
          reply,
          request,
          409,
          'Conflict',
          'This conversation cannot receive another message right now.',
          {
            code: 'MESSAGE_REQUEST_UNAVAILABLE',
          },
        );
      }
      return sendApiError(
        reply,
        request,
        500,
        'Internal Server Error',
        'Could not create the direct conversation.',
        {
          code: 'DATABASE_ERROR',
        },
      );
    }

    const result = creationResult as {
      success?: boolean;
      created?: boolean;
      messageCreated?: boolean;
      notificationTriggered?: boolean;
      code?: string;
      conversation?: Record<string, unknown> & { id?: string };
      initialMessage?: Record<string, unknown> | null;
    } | null;

    if (result?.success !== true || !result.conversation?.id) {
      const code = result?.code || 'ATOMIC_CREATE_INVALID_RESULT';
      if (code === 'IDEMPOTENCY_KEY_REUSE') {
        return sendApiError(
          reply,
          request,
          409,
          'Conflict',
          'The retry token was already used for a different message.',
          {
            code,
          },
        );
      }
      request.log.error({ code }, 'Atomic DM conversation creation returned an invalid result');
      return sendApiError(
        reply,
        request,
        500,
        'Internal Server Error',
        'Could not create the direct conversation.',
        {
          code: code === 'INVALID_CONVERSATION' ? 'VALIDATION_ERROR' : 'DATABASE_ERROR',
        },
      );
    }

    const firstMessageId = result.initialMessage?.id;
    if (
      result.messageCreated &&
      result.notificationTriggered &&
      typeof firstMessageId === 'string'
    ) {
      await notifyDirectMessage(
        request.log,
        recipientId,
        result.conversation.id,
        firstMessageId,
        result.conversation.status === 'pending',
      );
    }

    return reply.status(result.created ? 201 : 200).send({
      success: true,
      conversation: result.conversation,
      ...(result.initialMessage ? { initialMessage: result.initialMessage } : {}),
      notificationTriggered: result.notificationTriggered === true,
    });
  });

  /**
   * POST /api/v1/dm/conversations/:id/messages
   * Send a message in an existing conversation
   */
  app.post<{
    Params: { id: string };
    Body: {
      content: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video' | 'audio' | 'document';
    };
  }>(
    '/api/v1/dm/conversations/:id/messages',
    { schema: sendMessageSchema },
    async (request, reply) => {
      const auth = await resolveAuthUser(request);
      if (!auth) {
        return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
          code: 'UNAUTHORIZED',
        });
      }

      const conversationId = request.params.id;
      const { content: rawContent, mediaUrl, mediaType } = request.body || {};
      const content = rawContent?.trim();

      if (!content && !mediaUrl) {
        return sendApiError(
          reply,
          request,
          400,
          'Bad Request',
          'Message content or media is required',
          {
            code: 'VALIDATION_ERROR',
          },
        );
      }

      if (!isSupabaseConfigured) {
        if (isTestMockRuntime()) {
          return reply.send({
            success: true,
            message: {
              id: `msg-${Date.now()}`,
              conversation_id: conversationId,
              sender_id: auth.userId,
              content: content || '',
              media_url: mediaUrl,
              media_type: mediaType,
              is_media_locked: false,
              created_at: new Date().toISOString(),
            },
          });
        }
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Direct messaging storage is unavailable.',
          {
            code: 'DATABASE_UNAVAILABLE',
          },
        );
      }

      // Verify conversation membership
      const { data: conv, error: convErr } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (convErr || !conv) {
        return sendApiError(reply, request, 404, 'Not Found', 'Conversation not found', {
          code: 'NOT_FOUND',
        });
      }

      if (conv.participant_one !== auth.userId && conv.participant_two !== auth.userId) {
        return sendApiError(reply, request, 403, 'Forbidden', 'Not a conversation participant', {
          code: 'FORBIDDEN',
        });
      }

      const recipientId =
        conv.participant_one === auth.userId ? conv.participant_two : conv.participant_one;

      // Verify blocklist
      const { data: isBlocked, error: blocklistErr } = await supabase
        .from('blocked_users')
        .select('blocker_id')
        .or(
          `and(blocker_id.eq.${auth.userId},blocked_id.eq.${recipientId}),and(blocker_id.eq.${recipientId},blocked_id.eq.${auth.userId})`,
        )
        .maybeSingle();

      if (blocklistErr) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Could not check messaging permissions.',
          {
            code: 'DM_SAFETY_CHECK_UNAVAILABLE',
          },
        );
      }
      if (isBlocked) {
        return sendApiError(reply, request, 403, 'Forbidden', 'Cannot message a blocked user', {
          code: 'USER_BLOCKED',
        });
      }

      // Ticket 3.3: Mutual-accept for unsolicited media
      // If conversation is pending OR recipient has not accepted media, lock media behind consent shield
      const recipientAcceptedMedia =
        conv.participant_one === recipientId
          ? conv.media_accepted_by_one
          : conv.media_accepted_by_two;

      const isMediaLocked = !!mediaUrl && (conv.status === 'pending' || !recipientAcceptedMedia);

      // Insert message
      const { data: newMsg, error: msgErr } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: auth.userId,
          content: content ? content.trim() : mediaUrl ? '[Media Attachment]' : '',
          media_url: mediaUrl,
          media_type: mediaType,
          is_media_locked: isMediaLocked,
        })
        .select()
        .single();

      if (msgErr) {
        if (msgErr.code === 'P4111' || msgErr.code === 'P4112') {
          return sendApiError(
            reply,
            request,
            409,
            'Conflict',
            'This conversation cannot receive another message right now.',
            {
              code: 'MESSAGE_REQUEST_UNAVAILABLE',
            },
          );
        }
        return sendApiError(reply, request, 500, 'Internal Server Error', msgErr.message, {
          code: 'DATABASE_ERROR',
        });
      }

      // Ticket 3.6: Notification dispatch treatment
      let shouldNotify = false;
      let notificationTitle = 'New Message';
      let notificationBody = content ? content.slice(0, 100) : 'Sent an attachment';

      if (conv.status === 'accepted') {
        shouldNotify = true;
      } else if (conv.status === 'pending' && !conv.first_notification_sent) {
        // Single push notification on first message with generic copy (no raw content preview)
        shouldNotify = true;
        notificationTitle = 'New Message Request';
        notificationBody = 'You have received a new message request';

        const claimed = await supabase
          .from('conversations')
          .update({ first_notification_sent: true })
          .eq('id', conversationId)
          .eq('first_notification_sent', false)
          .select('id')
          .maybeSingle();
        if (claimed.error)
          request.log.warn({ code: claimed.error.code }, 'Could not claim DM request alert');
        shouldNotify = Boolean(claimed.data);
      }

      if (shouldNotify) {
        try {
          const { error } = await supabase.from('notification_log').insert({
            user_id: recipientId,
            trigger_type: 'system',
            title: notificationTitle,
            body: notificationBody,
            data: {
              conversationId,
              messageId: newMsg.id,
              senderId: auth.userId,
            },
            read: false,
          });
          if (error) throw error;
          await notifyDirectMessage(
            request.log,
            recipientId,
            conversationId,
            newMsg.id,
            conv.status === 'pending',
          );
        } catch (notifErr) {
          shouldNotify = false;
          app.log.warn({ err: notifErr }, 'Failed to insert into notification_log for DM');
        }
      }

      return reply.status(201).send({
        success: true,
        message: newMsg,
        notificationTriggered: shouldNotify,
        notificationDetails: shouldNotify
          ? { title: notificationTitle, body: notificationBody }
          : null,
      });
    },
  );

  app.patch<{
    Params: { id: string; messageId: string };
    Body: { content: string; previousEditedAt: string | null };
  }>(
    '/api/v1/dm/conversations/:id/messages/:messageId',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id', 'messageId'],
          properties: {
            id: { type: 'string', format: 'uuid' },
            messageId: { type: 'string', format: 'uuid' },
          },
        },
        body: {
          type: 'object',
          required: ['content', 'previousEditedAt'],
          additionalProperties: false,
          properties: {
            content: { type: 'string', minLength: 1, maxLength: 5000 },
            previousEditedAt: {
              anyOf: [{ type: 'string', format: 'date-time' }, { type: 'null' }],
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = await resolveAuthenticatedUser(request, reply);
      if (!auth) return;

      const content = request.body.content.trim();
      if (!content)
        return sendApiError(reply, request, 400, 'Bad Request', 'Message text is required');
      if (!isSupabaseConfigured) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Direct messaging storage is unavailable',
        );
      }

      const { data, error } = await supabase
        .rpc('edit_own_direct_message', {
          p_conversation_id: request.params.id,
          p_message_id: request.params.messageId,
          p_actor_id: auth.userId,
          p_content: content,
          p_previous_edit: request.body.previousEditedAt,
        })
        .single();

      if (error?.code === 'P0002')
        return sendApiError(reply, request, 404, 'Not Found', 'Editable message not found');
      if (error?.code === '42501')
        return sendApiError(reply, request, 403, 'Forbidden', 'This conversation is unavailable');
      if (error?.code === 'P4113') {
        return sendApiError(
          reply,
          request,
          409,
          'Conflict',
          'The edit window closed or the message changed',
          {
            code: 'MESSAGE_EDIT_CONFLICT',
          },
        );
      }
      if (error || !data) {
        request.log.error({ code: error?.code }, 'Could not save direct message edit');
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Could not save the message edit',
        );
      }
      return reply.send({ message: data });
    },
  );

  /**
   * POST /api/v1/dm/conversations/:id/accept
   * Accept a pending message request (moves to Chats and unlocks messaging)
   */
  app.post<{
    Params: { id: string };
  }>(
    '/api/v1/dm/conversations/:id/accept',
    { schema: { params: conversationIdParamSchema } },
    async (request, reply) => {
      const auth = await resolveAuthUser(request);
      if (!auth) {
        return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
          code: 'UNAUTHORIZED',
        });
      }

      const conversationId = request.params.id;

      if (!isSupabaseConfigured) {
        if (isTestMockRuntime()) return reply.send({ success: true, status: 'accepted' });
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Direct messaging storage is unavailable.',
          {
            code: 'DATABASE_UNAVAILABLE',
          },
        );
      }

      const { data: conv } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', conversationId)
        .maybeSingle();

      if (!conv || (conv.participant_one !== auth.userId && conv.participant_two !== auth.userId)) {
        return sendApiError(reply, request, 404, 'Not Found', 'Conversation not found', {
          code: 'NOT_FOUND',
        });
      }

      if (
        conv.status === 'declined' ||
        (conv.status === 'pending' &&
          (conv.initiated_by === auth.userId || !conv.last_message_preview))
      ) {
        return sendApiError(
          reply,
          request,
          403,
          'Forbidden',
          'Only the recipient can accept a received message request.',
          {
            code: 'INVALID_REQUEST_RECIPIENT',
          },
        );
      }

      // Move to accepted and enable media for this participant
      const updatePayload: Record<string, any> = {
        status: 'accepted',
        updated_at: new Date().toISOString(),
      };
      if (conv.participant_one === auth.userId) {
        updatePayload.media_accepted_by_one = true;
      } else {
        updatePayload.media_accepted_by_two = true;
      }

      const { data: accepted, error } = await supabase
        .from('conversations')
        .update(updatePayload)
        .eq('id', conversationId)
        .eq('status', conv.status)
        .select('id')
        .maybeSingle();

      if (error) {
        return sendApiError(reply, request, 500, 'Internal Server Error', error.message, {
          code: 'DATABASE_ERROR',
        });
      }
      if (!accepted) {
        return sendApiError(
          reply,
          request,
          409,
          'Conflict',
          'The message request changed. Refresh and try again.',
          {
            code: 'MESSAGE_REQUEST_CHANGED',
          },
        );
      }

      // Unlock media for messages in this thread
      await supabase
        .from('messages')
        .update({ is_media_locked: false })
        .eq('conversation_id', conversationId);

      return reply.send({ success: true, status: 'accepted' });
    },
  );

  /**
   * POST /api/v1/dm/conversations/:id/decline
   * Decline a pending message request silently
   */
  app.post<{
    Params: { id: string };
  }>(
    '/api/v1/dm/conversations/:id/decline',
    { schema: { params: conversationIdParamSchema } },
    async (request, reply) => {
      const auth = await resolveAuthUser(request);
      if (!auth) {
        return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
          code: 'UNAUTHORIZED',
        });
      }

      const conversationId = request.params.id;

      if (!isSupabaseConfigured) {
        if (isTestMockRuntime()) return reply.send({ success: true, status: 'declined' });
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Direct messaging storage is unavailable.',
          {
            code: 'DATABASE_UNAVAILABLE',
          },
        );
      }

      const { data: conversation, error: conversationError } = await supabase
        .from('conversations')
        .select('id, participant_one, participant_two, status')
        .eq('id', conversationId)
        .maybeSingle();

      if (conversationError) {
        return sendApiError(
          reply,
          request,
          500,
          'Internal Server Error',
          'Could not read the message request.',
          {
            code: 'DATABASE_ERROR',
          },
        );
      }
      if (
        !conversation ||
        (conversation.participant_one !== auth.userId &&
          conversation.participant_two !== auth.userId)
      ) {
        return sendApiError(reply, request, 404, 'Not Found', 'Conversation not found', {
          code: 'NOT_FOUND',
        });
      }
      if (conversation.status === 'declined') {
        return reply.send({ success: true, status: 'declined' });
      }
      if (conversation.status !== 'pending') {
        return sendApiError(
          reply,
          request,
          409,
          'Conflict',
          'Only a pending message request can be declined.',
          {
            code: 'REQUEST_NOT_PENDING',
          },
        );
      }

      const { data: updated, error } = await supabase
        .from('conversations')
        .update({ status: 'declined', updated_at: new Date().toISOString() })
        .eq('id', conversationId)
        .eq('status', 'pending')
        .or(`participant_one.eq.${auth.userId},participant_two.eq.${auth.userId}`)
        .select('id')
        .maybeSingle();

      if (error) {
        return sendApiError(reply, request, 500, 'Internal Server Error', error.message, {
          code: 'DATABASE_ERROR',
        });
      }
      if (!updated) {
        const { data: latest, error: latestError } = await supabase
          .from('conversations')
          .select('status')
          .eq('id', conversationId)
          .maybeSingle();
        if (latestError) {
          return sendApiError(
            reply,
            request,
            500,
            'Internal Server Error',
            'Could not confirm request status.',
            {
              code: 'DATABASE_ERROR',
            },
          );
        }
        if (latest?.status === 'declined') {
          return reply.send({ success: true, status: 'declined' });
        }
        return sendApiError(
          reply,
          request,
          409,
          'Conflict',
          'Message request changed before it could be declined.',
          {
            code: 'REQUEST_STATUS_CHANGED',
          },
        );
      }

      return reply.send({ success: true, status: 'declined' });
    },
  );

  /**
   * POST /api/v1/dm/block-report
   * One-tap Block and Report user (Ticket 3.4)
   */
  app.post<{
    Body: { targetUserId: string; reason?: string; description?: string; conversationId?: string };
  }>('/api/v1/dm/block-report', { schema: blockReportSchema }, async (request, reply) => {
    const auth = await resolveAuthUser(request);
    if (!auth) {
      return sendApiError(reply, request, 401, 'Unauthorized', 'Authentication required', {
        code: 'UNAUTHORIZED',
      });
    }

    const { targetUserId, reason = 'harassment', description, conversationId } = request.body || {};
    if (!targetUserId || targetUserId === auth.userId) {
      return sendApiError(
        reply,
        request,
        400,
        'Bad Request',
        'Valid targetUserId required and cannot be self',
        {
          code: 'VALIDATION_ERROR',
        },
      );
    }

    if (isSupabaseConfigured) {
      // 1. Insert into blocked_users
      await supabase
        .from('blocked_users')
        .upsert(
          { blocker_id: auth.userId, blocked_id: targetUserId },
          { onConflict: 'blocker_id,blocked_id' },
        );

      // 2. Feed into Phase 1 moderation queue as pending report awaiting human review
      await supabase.from('reports').insert({
        reporter_id: auth.userId,
        reported_user_id: targetUserId,
        conversation_id: conversationId ?? null,
        reason,
        description: description ?? null,
        status: 'pending',
      });

      // 3. Mark conversation declined if conversationId provided
      if (conversationId) {
        await supabase
          .from('conversations')
          .update({ status: 'declined' })
          .eq('id', conversationId);
      }
    }

    return reply.send({
      success: true,
      blocked: true,
      reported: true,
      targetUserId,
    });
  });

  /**
   * 6. POST /api/v1/dm/messages/read
   * Mark all unread incoming messages in a conversation as read.
   * Strangler Migration — Class B (Method 56: markConversationMessagesRead)
   */
  app.post<{
    Body: { conversationId: string; userId?: string };
  }>(
    '/api/v1/dm/messages/read',
    {
      schema: {
        body: {
          type: 'object',
          required: ['conversationId'],
          properties: {
            conversationId: { type: 'string', minLength: 1, maxLength: 64 },
            userId: { type: 'string', minLength: 1, maxLength: 64 },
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
      const { conversationId } = request.body;
      const now = new Date().toISOString();

      if (!isSupabaseConfigured) {
        return sendApiError(
          reply,
          request,
          503,
          'Service Unavailable',
          'Database service is currently unconfigured or unavailable',
          {
            code: 'SERVICE_UNAVAILABLE',
          },
        );
      }

      try {
        const { data: conversation, error: lookupError } = await supabase
          .from('conversations')
          .select('participant_one, participant_two, status')
          .eq('id', conversationId)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (
          !conversation ||
          ![conversation.participant_one, conversation.participant_two].includes(userId)
        ) {
          return sendApiError(reply, request, 404, 'Not Found', 'Conversation not found', {
            code: 'NOT_FOUND',
          });
        }
        if (conversation.status !== 'accepted') return reply.send({ success: true });

        const { error } = await supabase
          .from('messages')
          .update({ read_at: now })
          .eq('conversation_id', conversationId)
          .neq('sender_id', userId)
          .is('read_at', null);

        if (error) {
          app.log.error(
            { err: error.message, conversationId, userId },
            'Database update for read messages failed',
          );
          return sendApiError(
            reply,
            request,
            500,
            'Internal Server Error',
            'Database error updating message read status',
            {
              code: 'DATABASE_ERROR',
            },
          );
        }
      } catch (err: any) {
        app.log.error(
          { err: err?.message, conversationId, userId },
          'Exception updating read messages in DB',
        );
        return sendApiError(
          reply,
          request,
          500,
          'Internal Server Error',
          'Database error updating message read status',
          {
            code: 'DATABASE_ERROR',
          },
        );
      }

      return reply.send({
        success: true,
        conversationId,
        userId,
        readAt: now,
      });
    },
  );
};
