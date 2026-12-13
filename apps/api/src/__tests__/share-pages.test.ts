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
    app.get('/api/v1/states/TS/constituencies/1', async () => ({
      name: 'Sirpur',
      stateCode: 'TS',
      district: 'Kumuram Bheem Asifabad',
      currentMLA: 'Palvai Harish Babu',
      currentParty: 'BJP',
      electoralStatistics: {
        year: 2023,
        registeredElectors: 227164,
        votesPolled: 187057,
        turnoutPercent: 82.34,
        sourceUrl: 'https://www.eci.gov.in/electors.pdf',
      },
    }));
    app.get('/api/v1/states/TS/constituencies/1/podium', async () => [
      {
        year: 2024,
        constituencyName: 'Different historical seat',
        winner: { name: 'Different candidate' },
      },
      {
        year: 2023,
        constituencyName: 'Sirpur',
        winner: { name: 'Palvai Harish Babu', votes: 63702 },
        firstRunnerUp: { name: 'Koneru Konappa', votes: 60614 },
        marginWinnerToRunnerUp1: 3088,
        resultSourceUrl: 'https://www.eci.gov.in/results.pdf',
      },
    ]);
    app.get('/api/v1/lmx/live/:id', async () => ({
      title: 'Private stream',
      visibility_mode: 'private',
      buffer_state: 'cleared',
      status: 'live',
    }));
    await app.register(sharePageRoutes);
  });

  it('shows a dated election and participation alongside current representation', async () => {
    const response = await app.inject({ url: '/share/constituency/TS-AC-1' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('Current MLA');
    expect(response.body).toContain('2023 Assembly election');
    expect(response.body).toContain('Koneru Konappa');
    expect(response.body).toContain('3,088');
    expect(response.body).toContain('2,27,164');
    expect(response.body).toContain('82.34%');
    expect(response.body).toContain('https://www.eci.gov.in/results.pdf');
    expect(response.body).toContain('https://www.eci.gov.in/electors.pdf');
    expect(response.body).not.toContain('Different candidate');
    expect(response.body).not.toContain('Not available');
    expect(response.body).not.toContain('Explore in browser');
  });

  it('shows the actual published poll choices in their stored order', async () => {
    query.maybeSingle.mockResolvedValue({
      data: {
        content: 'Which local issue should we discuss first?',
        type: 'poll',
        polls: [
          {
            question: 'Which local issue should we discuss first?',
            total_votes: 0,
            is_closed: false,
            poll_options: [
              { label: 'Safe crossings', sort_order: 1 },
              { label: 'Bus connections', sort_order: 0 },
            ],
          },
        ],
      },
    });
    const response = await app.inject({ url: '/share/post/' + id });
    expect(response.statusCode).toBe(200);
    expect(response.body.indexOf('Bus connections')).toBeLessThan(
      response.body.indexOf('Safe crossings'),
    );
    expect(response.body).toContain('Votes recorded</dt><dd>0');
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
