jest.mock('../lib/supabase', () => ({
  supabase: { from: jest.fn() },
  isSupabaseConfigured: true,
}));
jest.mock('../lib/errorReporting', () => ({
  captureException: jest.fn(),
  addBreadcrumb: jest.fn(),
}));

import { supabase } from '../lib/supabase';
import {
  fetchBlendedFeed,
  fetchFeedForState,
  fetchPostsByAuthor,
  fetchShorts,
} from '../lib/supabaseDataService';
import { LEGACY_SYNTHETIC_POSTS_FILTER } from '../lib/legacySyntheticPosts';

const mockFrom = supabase.from as jest.Mock;

function makeFeedQuery() {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['eq', 'is', 'like', 'not', 'or', 'lt', 'gte', 'order']) {
    query[method] = jest.fn(() => query);
  }
  query.limit = jest.fn().mockResolvedValue({ data: [], error: null });
  query.range = jest.fn().mockResolvedValue({ data: [], error: null });
  return query;
}

describe('legacy synthetic posts are excluded from every mobile feed read path', () => {
  afterEach(() => jest.resetAllMocks());

  it('excludes them from author profile post lists', async () => {
    const query = makeFeedQuery();
    mockFrom.mockReturnValue({ select: () => query });

    await fetchPostsByAuthor('author-1');

    expect(query.not).toHaveBeenCalledWith('id', 'in', LEGACY_SYNTHETIC_POSTS_FILTER);
  });

  it('excludes them from the blended latest and archive feed', async () => {
    const query = makeFeedQuery();
    mockFrom.mockReturnValue({ select: () => query });

    await expect(fetchBlendedFeed(null, null, 'TS', 10, [], 'archive', 0)).resolves.toEqual([]);

    expect(query.not).toHaveBeenCalledWith('id', 'in', LEGACY_SYNTHETIC_POSTS_FILTER);
    expect(query.or).toHaveBeenCalledWith('follows_publisher.eq.true,state_code.eq.TS');
    expect(query.lt).toHaveBeenCalledWith('created_at', expect.any(String));
    expect(query.gte).not.toHaveBeenCalled();
    expect(query.range).toHaveBeenCalledWith(0, 9);
  });

  it('excludes them from a state feed', async () => {
    const query = makeFeedQuery();
    mockFrom.mockReturnValue({ select: () => query });

    await fetchFeedForState('TS');

    expect(query.not).toHaveBeenCalledWith('id', 'in', LEGACY_SYNTHETIC_POSTS_FILTER);
  });

  it('reads nationwide posts across states while using the published-post view and archive cutoff', async () => {
    const query = makeFeedQuery();
    mockFrom.mockReturnValue({ select: () => query });

    await expect(fetchBlendedFeed(null, null, 'IN', 10, [], 'archive', 10)).resolves.toEqual([]);

    expect(mockFrom).toHaveBeenCalledWith('feed_posts_with_publisher');
    expect(query.or).not.toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith('is_deleted', false);
    expect(query.not).toHaveBeenCalledWith('id', 'in', LEGACY_SYNTHETIC_POSTS_FILTER);
    expect(query.lt).toHaveBeenCalledWith('created_at', expect.any(String));
    expect(query.range).toHaveBeenCalledWith(10, 19);
  });

  it('keeps approved Shorts eligible across India and preserves the state filter for a state', async () => {
    const query = makeFeedQuery();
    mockFrom.mockReturnValue({ select: () => query });

    await fetchShorts('IN', 'recent', 0, 10);
    expect(query.eq.mock.calls).toEqual([['status', 'approved']]);
    expect(query.like).toHaveBeenCalledWith('video_url', '%.mp4');
    expect(query.range).toHaveBeenCalledWith(0, 9);

    await fetchShorts('TS', 'recent', 10, 10);
    expect(query.eq).toHaveBeenCalledWith('state_code', 'TS');
    expect(query.range).toHaveBeenCalledWith(10, 19);
  });
});
