import Fastify from 'fastify';
import { productDashboardRoutes } from '../routes/productDashboard';
import { universalAnalyticsRoutes } from '../routes/universalAnalytics';
import { supabase } from '../lib/supabase';

jest.mock('../lib/runtimeEnvironment', () => ({
  isProductionLikeRuntime: () => true,
  isIsolatedTestRuntime: () => false,
}));

jest.mock('../lib/supabase', () => ({
  isSupabaseAvailable: () => true,
  isUsingServiceRole: true,
  supabase: {
    auth: { getUser: jest.fn() },
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

const screenEvent = {
  eventName: 'screen_viewed',
  anonymousId: 'anon_example',
  sessionId: 'session_example',
  screen: '/messages/[conversationId]',
  appVersion: '0.1.0',
};

describe('product usage routes on a deployed runtime', () => {
  const app = Fastify();
  const insert = jest.fn().mockResolvedValue({ error: null });
  const bearer = { authorization: 'Bearer valid-test-credential' };

  beforeAll(async () => {
    await app.register(universalAnalyticsRoutes);
    await app.register(productDashboardRoutes);
  });
  afterAll(async () => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.from as jest.Mock).mockReturnValue({ insert });
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({
      error: null,
      data: { user: { id: 'actual-member', app_metadata: { role: 'admin' } } },
    });
  });

  it('records an opted-in screen without message content or dynamic identifiers', async () => {
    const result = await app.inject({
      method: 'POST',
      url: '/api/v1/analytics/events',
      headers: bearer,
      payload: {
        consentVersion: 1,
        events: [
          {
            ...screenEvent,
            userId: 'wrong-member',
            metadata: { text: 'private' },
            geography: { acId: 'private-location' },
            entity: { entityId: 'private-conversation' },
          },
        ],
      },
    });
    expect(result.statusCode).toBe(201);
    expect(insert).toHaveBeenCalledWith([
      expect.objectContaining({
        user_id: 'actual-member',
        screen: '/messages/[conversationId]',
        metadata: { consentVersion: 1 },
        entity: {},
        geography: {},
      }),
    ]);
  });

  it('requires consent and a supported static screen before writing an event', async () => {
    const url = '/api/v1/analytics/events';
    expect(
      (await app.inject({ method: 'POST', url, payload: { events: [screenEvent] } })).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'POST',
          url,
          payload: {
            consentVersion: 1,
            events: [{ ...screenEvent, screen: '/messages/private-id' }],
          },
        })
      ).statusCode,
    ).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('requires admin authentication and requests the selected date range from Supabase', async () => {
    const url = '/api/v1/dashboard/usage?days=7';
    expect((await app.inject({ url })).statusCode).toBe(401);
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: { observedEvents: 3 }, error: null });
    const response = await app.inject({ url, headers: bearer });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.json().data.observedEvents).toBe(3);
    expect(supabase.rpc).toHaveBeenCalledWith('get_product_usage_report', { p_days: 7 });
  });
});
