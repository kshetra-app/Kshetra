import Fastify from 'fastify';
import { shareAppPath } from '@kshetra/shared';
import { publicSupabase } from '../lib/supabase';
import { sharePageRoutes } from '../routes/sharePages';

jest.mock('../lib/supabase', () => ({
  isPublicSupabaseConfigured: true,
  publicSupabase: { from: jest.fn() },
}));
jest.mock('../services/publicWebService', () => ({ publicWebService: {} }));

const id = '58733869-c5c1-4ffa-b2ca-1616d2248870';
const query = {
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  in: jest.fn().mockReturnThis(),
  maybeSingle: jest.fn(),
};

describe('public share links', () => {
  const app = Fastify();
  beforeAll(async () => {
    app.get('/api/v1/lmx/live/:id', async () => ({
      title: 'Private stream',
      visibility_mode: 'private',
      buffer_state: 'cleared',
      status: 'live',
    }));
    await app.register(sharePageRoutes);
  });
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(publicSupabase.from).mockReturnValue(query as never);
  });
  afterAll(async () => app.close());

  it('links exactly to the published post and escapes author text', async () => {
    query.maybeSingle.mockResolvedValue({
      data: {
        content: 'Local forum <script>alert(1)</script>',
        type: 'discussion',
        state_code: 'TS',
      },
    });
    const response = await app.inject({ url: '/share/post/' + id });
    expect(response.statusCode).toBe(200);
    expect(query.in).toHaveBeenCalledWith('review_status', ['approved', 'previously_published']);
    expect(query.eq).toHaveBeenCalledWith('is_deleted', false);
    expect(response.body).toContain('Local forum &lt;script&gt;');
    expect(response.body).not.toContain('<script>');
    expect(response.body).toContain('kshetra:///feed?postId=' + id);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('leaves unpublished records and private broadcasts unavailable to external recipients', async () => {
    query.maybeSingle.mockResolvedValue({ data: null });
    const hidden = await app.inject({ url: '/share/short/' + id });
    expect(query.eq).toHaveBeenCalledWith('status', 'approved');
    expect(hidden.statusCode).toBe(404);
    const privateLive = await app.inject({ url: '/share/live/' + id });
    expect(privateLive.statusCode).toBe(404);
    expect(privateLive.body).not.toContain('Private stream');
  });

  it('publishes the approved Short cover and permits the configured storage redirect', async () => {
    const restore = jest.replaceProperty(process, 'env', { ...process.env, APP_ENV: 'staging' });
    try {
      query.maybeSingle.mockResolvedValue({
        data: { title: 'A Short', uploaded_by: 'owner', video_url: `owner/${id}.mp4` },
      });
      const response = await app.inject({ url: '/share/short/' + id });
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain(`src="/api/v1/shorts/${id}/thumbnail"`);
      expect(response.headers['content-security-policy']).toContain(
        "img-src 'self' https://fkpigozcqnmcvofuksar.supabase.co",
      );
    } finally {
      restore.restore();
    }
  });

  it('links a historical candidate to the same contest and accepts only recognized destinations', async () => {
    const response = await app.inject({
      url: '/share/legislator/MLA_TS_2019_89_W?contest=by-election',
    });
    expect(response.body).toContain(
      'kshetra:///legislator/MLA_TS_2019_89_W?contestType=by-election',
    );
    expect(shareAppPath('member', 'https://elsewhere.example')).toBeUndefined();
    expect(shareAppPath('other', id)).toBeUndefined();
  });
});
