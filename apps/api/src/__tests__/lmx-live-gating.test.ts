import fastify, { type FastifyInstance } from 'fastify';
import { isSupabaseConfigured, setSupabaseConfiguredForTesting, supabase } from '../lib/supabase';
import * as media from '../lib/mediaPipeline';
import { lmxRoutes } from '../routes/lmx';
import { canPublishLiveWithoutReview, isStagingLiveDeployment } from '../lib/liveHostAccess';
import { ENVIRONMENT_CONFIGS } from '@kshetra/shared';

const validLiveEventBody = () => ({
  stream_id: 'stream-auth-test',
  reporter_id: 'spoofed-user-id',
  reporter_name: 'Untrusted Reporter Name',
  title: 'Live community meeting',
  issue_category: 'general',
});

describe('FIX-3: Server-side Live Gating Authentication & Role Checks', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = fastify();
    await app.register(lmxRoutes);
    await app.ready();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  beforeEach(() => {
    jest.spyOn(supabase, 'from').mockImplementation(((table: string) => {
      if (table === 'user_profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: null, // Profile not found -> 403 PROFILE_NOT_FOUND
                error: null,
              }),
            }),
          }),
        } as any;
      }
      return {} as any;
    }) as any);
  });

  it('includes public regional broadcasts in both nationwide queries and narrows a state request', async () => {
    const wasConfigured = isSupabaseConfigured;
    setSupabaseConfiguredForTesting(true);
    const config = jest.spyOn(media, 'getHostedLiveConfig').mockReturnValue(null);
    const eq = jest.fn();
    const query = {
      select() {
        return this;
      },
      in() {
        return this;
      },
      eq(key: string, value: string) {
        eq(key, value);
        return this;
      },
      order() {
        return this;
      },
      limit() {
        return this;
      },
      then: (resolve: (response: unknown) => void) =>
        resolve({ data: [{ id: 'stream', state_code: 'TS' }], error: null }),
    };
    jest.mocked(supabase.from).mockReturnValue(query as never);
    try {
      for (const state of ['', '?state=IN']) {
        eq.mockClear();
        const response = await app.inject(`/api/v1/lmx/live${state}`);
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([{ id: 'stream', state_code: 'TS' }]);
        expect(eq.mock.calls).toEqual([['visibility_mode', 'public']]);
      }
      const regional = await app.inject('/api/v1/lmx/live?state=TS');
      expect(regional.statusCode).toBe(200);
      expect(eq).toHaveBeenCalledWith('state_code', 'TS');
    } finally {
      config.mockRestore();
      setSupabaseConfiguredForTesting(wasConfigured);
    }
  });

  it('rejects unauthenticated requests even if body claims admin and verified', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/lmx/live',
      payload: validLiveEventBody(),
    });

    expect(res.statusCode).toBe(401);
    const data = JSON.parse(res.payload);
    expect(data.code).toBe('UNAUTHORIZED');
  });

  it('rejects spoofed body roles if database profile does not exist or has citizen role', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/lmx/live',
      headers: {
        'x-user-id': '00000000-0000-0000-0000-000000000999',
      },
      payload: validLiveEventBody(),
    });

    // Must return 403 because real DB profile is not verified admin
    expect(res.statusCode).toBe(403);
    const data = JSON.parse(res.payload);
    expect(['PROFILE_NOT_FOUND', 'INELIGIBLE_ROLE', 'UNVERIFIED']).toContain(data.code);
  });

  it('rejects x-user-id header in production environment without valid bearer token', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/lmx/live',
        headers: {
          'x-user-id': '00000000-0000-0000-0000-000000000999',
        },
        payload: validLiveEventBody(),
      });

      expect(res.statusCode).toBe(401);
      const data = JSON.parse(res.payload);
      expect(data.code).toBe('UNAUTHORIZED');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  describe('account-scoped Staging broadcast test mode', () => {
    const stage = ENVIRONMENT_CONFIGS.staging;
    const production = ENVIRONMENT_CONFIGS.production;
    const userId = '00000000-0000-0000-0000-000000000124';
    const headers = { authorization: 'Bearer session-from-supabase' };
    let authorization: {
      appMetadata: boolean;
      confirmedEmail: boolean;
      verification: string | null;
      role: string;
      suspended: boolean;
    };
    const original = { ...process.env };

    beforeEach(() => {
      process.env.RAILWAY_ENVIRONMENT_NAME = 'Staging';
      process.env.APP_ENV = 'staging';
      process.env.SUPABASE_URL = stage.supabaseUrl;
      authorization = {
        appMetadata: true,
        confirmedEmail: true,
        verification: null,
        role: 'citizen',
        suspended: false,
      };
      jest.spyOn(media, 'getHostedLiveConfig').mockReturnValue({
        host: 'media.railway.internal',
        studioOrigin: stage.apiBaseUrl,
        signingKey: 'a'.repeat(64),
        controlPassword: 'test-control-password',
        publicTcpPort: 50000,
      });
      jest.spyOn(media, 'isHostedLiveReady').mockResolvedValue(true);
      jest.spyOn(supabase.auth, 'getUser').mockImplementation(
        async () =>
          ({
            data: {
              user: {
                id: userId,
                email_confirmed_at: authorization.confirmedEmail
                  ? '2026-11-01T00:00:00Z'
                  : undefined,
                app_metadata: authorization.appMetadata ? { poligram_staging_live_test: true } : {},
                user_metadata: { poligram_staging_live_test: true },
              },
            },
            error: null,
          }) as never,
      );
      jest.spyOn(supabase, 'from').mockImplementation(((table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data:
                table === 'user_profiles'
                  ? {
                      role: authorization.role,
                      display_name: 'QA Broadcaster',
                      verification_status: 'verified',
                      is_suspended: authorization.suspended,
                    }
                  : authorization.verification
                    ? { status: authorization.verification }
                    : null,
              error: null,
            }),
          }),
        }),
      })) as never);
    });

    afterEach(() => {
      process.env = { ...original };
      jest.restoreAllMocks();
    });

    it('starts a labeled broadcast for a real allowed citizen and forwards the audit data', async () => {
      const gate = await app.inject({ method: 'GET', url: '/api/v1/lmx/host-access', headers });
      expect(gate.json()).toEqual({
        mode: 'staging_test',
        publishAvailable: true,
        reviewRequired: false,
      });
      const rpc = jest.spyOn(supabase, 'rpc').mockResolvedValue({
        data: { id: userId, status: 'preparing', buffer_state: 'buffering' },
        error: null,
      } as never);
      const created = await app.inject({
        method: 'POST',
        url: '/api/v1/lmx/live',
        headers,
        payload: { ...validLiveEventBody(), device_context: { model: 'Test Android' } },
      });
      expect(created.statusCode).toBe(201);
      expect(rpc).toHaveBeenCalledWith(
        'create_hosted_live_event',
        expect.objectContaining({
          p_reporter_id: userId,
          p_event: expect.objectContaining({
            reporter_id: userId,
            staging_test: true,
            reporter_name: '[Staging test] QA Broadcaster',
            accreditation_tier: 'citizen',
          }),
          p_device_context: { model: 'Test Android' },
        }),
      );
    });

    it('honors email and account restrictions and ignores self-declared test permission', async () => {
      for (const [changes, reason] of [
        [{ confirmedEmail: false }, 'UNVERIFIED_EMAIL'],
        [{ confirmedEmail: true, verification: 'suspended' }, 'SUSPENDED'],
        [{ appMetadata: false, verification: null }, 'UNVERIFIED'],
        [{ role: 'journalist' }, 'UNVERIFIED'],
        [{ verification: 'verified', suspended: true }, 'SUSPENDED'],
      ] as const) {
        Object.assign(authorization, changes);
        const gate = await app.inject({ method: 'GET', url: '/api/v1/lmx/host-access', headers });
        expect(gate.json()).toEqual({ mode: 'blocked', reason, publishAvailable: false });
        const denied = await app.inject({
          method: 'POST',
          url: '/api/v1/lmx/live',
          headers,
          payload: validLiveEventBody(),
        });
        expect(denied.statusCode).toBe(403);
        expect(denied.json().code).toBe(reason);
      }
    });

    it('requires the Staging deployment, database and Studio origin together', async () => {
      expect(isStagingLiveDeployment(stage.apiBaseUrl)).toBe(true);
      expect(isStagingLiveDeployment(production.apiBaseUrl)).toBe(false);
      expect(canPublishLiveWithoutReview(production.apiBaseUrl)).toBe(false);
      expect(
        canPublishLiveWithoutReview(stage.apiBaseUrl, {
          ...process.env,
          LMX_STAGING_REVIEW_REQUIRED: 'true',
        }),
      ).toBe(false);
      expect(
        isStagingLiveDeployment(stage.apiBaseUrl, {
          ...process.env,
          SUPABASE_URL: production.supabaseUrl,
        }),
      ).toBe(false);
      process.env.RAILWAY_ENVIRONMENT_NAME = 'production';
      const gate = await app.inject({ method: 'GET', url: '/api/v1/lmx/host-access', headers });
      expect(gate.json()).toEqual({
        mode: 'blocked',
        reason: 'UNVERIFIED',
        publishAvailable: false,
      });
      authorization.role = 'journalist';
      authorization.verification = 'verified';
      const reviewerFlow = await app.inject({
        method: 'GET',
        url: '/api/v1/lmx/host-access',
        headers,
      });
      expect(reviewerFlow.json()).toEqual({ mode: 'reviewed', publishAvailable: true });
    });

    it('gives verified contributors instant publication in Staging without treating them as test accounts', async () => {
      authorization.appMetadata = false;
      authorization.verification = 'pending';
      const path = '/api/v1/lmx/host-access';
      const before = await app.inject({ method: 'GET', url: path, headers });
      expect(before.json()).toEqual({
        mode: 'blocked',
        reason: 'UNVERIFIED',
        publishAvailable: false,
      });

      authorization.verification = 'verified';
      const approved = await app.inject({ method: 'GET', url: path, headers });
      expect(approved.json()).toEqual({
        mode: 'reviewed',
        publishAvailable: true,
        reviewRequired: false,
      });
      expect(approved.headers['cache-control']).toBe('no-store');
      const rpc = jest.spyOn(supabase, 'rpc').mockResolvedValue({
        data: { id: userId, status: 'preparing', buffer_state: 'buffering' },
        error: null,
      } as never);
      const created = await app.inject({
        method: 'POST',
        url: '/api/v1/lmx/live',
        headers,
        payload: validLiveEventBody(),
      });
      expect(created.statusCode).toBe(201);
      expect(rpc).toHaveBeenCalledWith(
        'create_hosted_live_event',
        expect.objectContaining({
          p_reporter_id: userId,
          p_event: expect.objectContaining({ staging_test: false, buffer_state: 'buffering' }),
        }),
      );
    });
  });
});
