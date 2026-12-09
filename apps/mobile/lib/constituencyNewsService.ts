import { filterNewsByScope, getYouTubeVideoId, isFreshNewsTimestamp } from '@kshetra/shared';
import type { NewsItem } from './newsTypes';

export type ConstituencyNewsScope = 'constituency' | 'district' | 'state';

const PLACE_BOUNDARY = '[^\\p{L}\\p{M}\\p{N}]';
const CONSTITUENCY_LABEL =
  'constituency|assembly seats?|నియోజకవర్గ[\\p{L}\\p{M}]*|निर्वाचन क्षेत्र|विधानसभा क्षेत्र|ವಿಧಾನಸಭಾ ಕ್ಷೇತ್ರ|ಕ್ಷೇತ್ರ[\\p{L}\\p{M}]*|தொகுதி[\\p{L}\\p{M}]*|മണ്ഡല[\\p{L}\\p{M}]*|मतदारसंघ|বিধানসভা কেন্দ্র|વિધાનસભા બેઠક';
const DISTRICT_LABEL =
  'district|జిల్లా[\\p{L}\\p{M}]*|ज़िला|जिला|ज़िले|जिले|ಜಿಲ್ಲೆ[\\p{L}\\p{M}]*|மாவட்ட[\\p{L}\\p{M}]*|ജില്ല[\\p{L}\\p{M}]*|जिल्हा|जिल्ह्यात|জেলা[\\p{L}\\p{M}]*|જિલ્લા[\\p{L}\\p{M}]*';

function normalize(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\u200c\u200d]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

function placeLabel(names: readonly string[], label: string): RegExp | null {
  const alternatives = [...new Set(names.map(normalize).filter(Boolean))].map((name) =>
    name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  if (!alternatives.length) return null;
  const name = `(?:${alternatives.join('|')})`;
  return new RegExp(
    `(?:^|${PLACE_BOUNDARY})(?:${name} (?:${label})|(?:${label}) (?:of )?${name})(?=$|${PLACE_BOUNDARY})`,
    'iu',
  );
}

/** Publisher feed entries must point to an individual story or video. */
function articleUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    if (getYouTubeVideoId(url.href)) return url;
    if (/^\/(?:category|tag|topic|topics|author|search|feed|rss)(?:\/|$)/i.test(url.pathname)) {
      return null;
    }
    if (/\/(?:feed|rss)\/?$|\.(?:rss|xml)$/i.test(url.pathname)) return null;
    const parts = url.pathname.split('/').filter(Boolean);
    const leaf = parts.at(-1) ?? '';
    const hasArticleId = ['p', 'articleId', 'storyId'].some((key) =>
      /^\d+$/.test(url.searchParams.get(key) ?? ''),
    );
    return hasArticleId ||
      (/\.(?:html?|ece|aspx?)$/i.test(leaf) && !/^index\./i.test(leaf)) ||
      /\d{4,}$/.test(leaf) ||
      (parts.length > 1 && leaf.split('-').length > 2)
      ? url
      : null;
  } catch {
    return null;
  }
}

export function partitionConstituencyNews(
  items: readonly NewsItem[],
  state: string,
  constituencyId: string,
  names: { constituency: readonly string[]; district: readonly string[] },
): Record<ConstituencyNewsScope, NewsItem[]> {
  const groups: Record<ConstituencyNewsScope, NewsItem[]> = {
    constituency: [],
    district: [],
    state: [],
  };
  const constituency = placeLabel(names.constituency, CONSTITUENCY_LABEL);
  const district = placeLabel(names.district, DISTRICT_LABEL);
  const seen = new Set<string>();
  for (const item of filterNewsByScope(items, 'constituency', state, constituencyId)) {
    if (!isFreshNewsTimestamp(item.publishedAt)) continue;
    const url = articleUrl(item.sourceUrl);
    if (!url) continue;
    url.hash = '';
    if (seen.has(url.href)) continue;
    seen.add(url.href);

    // Only publisher-supplied geography or an explicit reference to the place
    // and its level qualifies. A town name alone can identify several places.
    const fields = [normalize(item.title), normalize(item.summary ?? '')];
    const scope =
      item.constituencyId === constituencyId || fields.some((text) => constituency?.test(text))
        ? 'constituency'
        : fields.some((text) => district?.test(text))
          ? 'district'
          : 'state';
    groups[scope].push(item);
  }
  return groups;
}
