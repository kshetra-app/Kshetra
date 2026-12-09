import { partitionConstituencyNews } from '../lib/constituencyNewsService';
import type { NewsItem } from '../lib/newsTypes';

const state = 'TS';
const seat = 'TS-AC-5';
const names = {
  constituency: ['Asifabad', 'ఆసిఫాబాద్'],
  district: ['Komaram Bheem Asifabad', 'కుమురం భీం ఆసిఫాబాద్'],
};

function story(id: string, options: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    title: 'State announces next budget session',
    sourceUrl: `https://example.com/news/story-${id}.html`,
    source: { id: 'publisher', name: 'Publisher', domain: 'example.com', language: 'en' },
    language: 'en',
    stateCode: state,
    scope: 'state',
    category: 'governance',
    publishedAt: new Date(Date.now() - 60_000).toISOString(),
    ...options,
  };
}

it('keeps only fresh, individual articles and preserves the exact URL and publisher metadata', () => {
  const local = story('local', {
    title: 'Asifabad constituency works discussed',
    sourceUrl: 'https://example.com/news/road-works-in-asifabad.html?edition=local&storyId=123',
  });
  const video = story('video', { sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  const items = [
    local,
    video,
    story('copy', { sourceUrl: `${local.sourceUrl}#comments` }),
    story('homepage', { sourceUrl: 'https://example.com/?utm_source=rss' }),
    story('section', { sourceUrl: 'https://example.com/news/telangana/' }),
    story('category', { sourceUrl: 'https://example.com/category/local-civic-news/' }),
    story('rss', { sourceUrl: 'https://example.com/news/round-up/feed' }),
    story('unsafe', { sourceUrl: 'file:///news/article.html' }),
    story('old', { publishedAt: '2000-01-01T01:00:00Z' }),
    story('undated', { publishedAt: '' }),
  ];
  expect(partitionConstituencyNews(items, state, seat, names)).toEqual({
    constituency: [local],
    district: [],
    state: [video],
  });
});

it('labels explicit English and Telugu matches at the right level and rejects unrelated geography', () => {
  const constituency = story('seat', { scope: 'constituency', constituencyId: seat });
  const teluguSeat = story('te-seat', { title: 'ఆసిఫాబాద్ నియోజకవర్గంలో రహదారి పనులు' });
  const district = story('district', {
    title: 'Schools reopen in Komaram Bheem Asifabad district',
  });
  const teluguDistrict = story('te-district', { title: 'కుమురం భీం ఆసిఫాబాద్ జిల్లాలో పాఠశాలలు' });
  const mention = story('mention', { title: 'A teacher from Asifabad received an award' });
  const similarName = story('similar', { title: 'Northasifabad constituency works reviewed' });
  const items = [
    constituency,
    teluguSeat,
    district,
    teluguDistrict,
    mention,
    similarName,
    story('different-seat', { scope: 'constituency', constituencyId: 'TS-AC-6' }),
    story('other-state', { stateCode: 'KA', title: district.title }),
    story('national', { scope: 'national', title: teluguSeat.title }),
  ];
  expect(partitionConstituencyNews(items, state, seat, names)).toEqual({
    constituency: [constituency, teluguSeat],
    district: [district, teluguDistrict],
    state: [mention, similarName],
  });
});
