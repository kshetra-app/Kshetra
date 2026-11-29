import type { FastifyPluginAsync } from 'fastify';
import type { DelimitationExplainerDTO, TimelineEventItem } from '@kshetra/shared';
import { isSupabaseConfigured, isUsingServiceRole, supabase } from '../lib/supabase';
import { isProductionLikeRuntime } from '../lib/runtimeEnvironment';
import {
  DELIMITATION_BILL_TITLE,
  DELIMITATION_SITTING_END,
  DELIMITATION_SITTING_NEWS,
  DELIMITATION_SITTING_START,
} from './delimitationTruth';
import { parseFeed } from './news/rssParser';

const SOURCE_ID = 'sansad_delimitation_2026_bills';
const BILL_INDEX = 'https://sansad.in/ls/legislation/bills';
const BILL_FEED = 'https://sansad.in/api_rs/legislation/getBills';
const COVERAGE_FEED = 'https://newsonair.gov.in/?s=delimitation&feed=rss2';
const EARLIEST_RECORD = DELIMITATION_SITTING_START;
const PUBLISHER = 'Parliament of India';
const MINUTE = 60_000;

const bills = [
  {
    number: '158',
    title: DELIMITATION_BILL_TITLE,
    query: 'Constitution',
    match:
      /^(?:the )?constitution (?:one hundred (?:and )?thirty second|132nd) amendment bill 2026$/,
  },
  {
    number: null,
    title: 'Delimitation (Second) Bill, 2026',
    query: 'Delimitation',
    match: /^(?:the )?delimitation (?:second|2nd|ii) bill 2026$/,
  },
  {
    number: null,
    title: 'Union Territories Laws (Amendment) Second Bill, 2026',
    query: 'Union Territories Laws',
    match: /^(?:the )?union territories laws amendment (?:second|2nd|ii) bill 2026$/,
  },
] as const;

type Parliament = DelimitationExplainerDTO['parliament'];
type Coverage = DelimitationExplainerDTO['coverage'];
const unchecked: Parliament = { checkedAt: null, status: 'awaiting_check', milestones: [] };
const unavailable: Parliament = { ...unchecked, status: 'unavailable' };

function readDate(value: unknown, today: string): string | undefined {
  if (typeof value !== 'string') return;
  const iso = /^(\d{4}-\d{2}-\d{2})(?:$|[ T])/.exec(value)?.[1];
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const date = iso ?? (local ? `${local[3]}-${local[2]}-${local[1]}` : undefined);
  if (!date || date < EARLIEST_RECORD || date > today) return;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date
    ? date
    : undefined;
}

function officialLink(value: unknown): string {
  if (typeof value === 'string') {
    try {
      const url = new URL(value);
      if (
        url.protocol === 'https:' &&
        ['sansad.in', 'egazette.gov.in'].includes(url.hostname) &&
        !url.username &&
        !url.password &&
        !url.port
      )
        return url.href;
    } catch {
      /* Use the official index when the record has no usable document link. */
    }
  }
  return BILL_INDEX;
}

export function parseParliamentMilestones(records: unknown[], today: string): TimelineEventItem[] {
  return bills.flatMap((bill) => {
    const matches = records.filter((entry): entry is Record<string, unknown> => {
      if (!entry || typeof entry !== 'object') return false;
      const record = entry as Record<string, unknown>;
      return (
        String(record.billYear) === '2026' &&
        (bill.number === null || String(record.billNumber).trim() === bill.number) &&
        typeof record.billName === 'string' &&
        bill.match.test(
          record.billName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim(),
        )
      );
    });
    if (matches.length > 1)
      throw new Error('Parliament returned duplicate records for a tracked bill');
    const row = matches[0];
    if (!row) return [];

    const introducedOn = readDate(row.billIntroducedDate, today);
    if (!introducedOn) return [];
    const stages = [
      {
        key: 'introduction',
        date: row.billIntroducedDate,
        file: row.billIntroducedFile,
        label: 'Introduction recorded',
      },
      {
        key: 'committee',
        date: row.referredToCommitteeDate,
        file: null,
        label: 'Referred to committee',
      },
      {
        key: 'lok-sabha',
        date: row.billPassedInLSDate,
        file: row.billPassedInLSFile,
        label: 'Lok Sabha passage recorded',
      },
      {
        key: 'rajya-sabha',
        date: row.billPassedInRSDate,
        file: row.billPassedInRSFile,
        label: 'Rajya Sabha passage recorded',
      },
      {
        key: 'assent',
        date: row.billAssentedDate,
        file: row.billGazettedFile,
        label: 'Presidential assent recorded',
      },
    ];
    return stages.flatMap((stage): TimelineEventItem[] => {
      const date = readDate(stage.date, today);
      if (!date || date < introducedOn) return [];
      return [
        {
          id: `sansad-2026-${bill.query.toLowerCase().replace(/ /g, '-')}-${stage.key}`,
          date,
          title: `${stage.label}: ${bill.title}`,
          description:
            stage.key === 'assent'
              ? 'Parliament’s record lists assent. Commencement and constituency changes require their own published evidence.'
              : 'This milestone is dated in Parliament’s bill record.',
          significance: 'high',
          category: 'parliamentary_debate',
          sourceUrl: officialLink(stage.file),
          authority: PUBLISHER,
          verified: true,
          eventType: stage.key === 'introduction' ? 'INTRODUCTION' : 'LEGISLATIVE_ACTION',
          outcome: stage.key === 'introduction' ? 'INTRODUCED' : undefined,
        },
      ];
    });
  });
}

function indiaDate(now: Date) {
  return new Date(now.getTime() + 330 * MINUTE).toISOString().slice(0, 10);
}

export function parliamentCheckInterval(now: Date): number {
  const day = indiaDate(now);
  return day >= DELIMITATION_SITTING_START && day <= DELIMITATION_SITTING_END
    ? 15 * MINUTE
    : 360 * MINUTE;
}

async function fetchBillRecords(query: string): Promise<unknown[]> {
  const url = new URL(BILL_FEED);
  const [year, month, day] = EARLIEST_RECORD.split('-');
  url.search = new URLSearchParams({
    billName: query,
    introductionDateFrom: `${day}/${month}/${year}`,
    page: '1',
    size: '50',
    locale: 'en',
    sortOn: 'billIntroducedDate',
    sortBy: 'desc',
  }).toString();
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`Parliament bill feed returned HTTP ${response.status}`);
  const text = await response.text();
  if (text.length > 1_000_000) throw new Error('Parliament response exceeds the expected size');
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed.records) || parsed._metadata?.totalPages > 1) {
    throw new Error('Parliament returned an incomplete bill result');
  }
  return parsed.records;
}

export function parseDelimitationCoverage(xml: string, now: Date): Coverage {
  if (!/<rss[\s>]/i.test(xml)) throw new Error('Akashvani returned an invalid RSS document');
  return parseFeed(xml).flatMap(({ title, publishedAt, link }): Coverage => {
    if (
      !publishedAt ||
      Date.parse(publishedAt) > now.getTime() ||
      indiaDate(new Date(publishedAt)) < '2026-11-27' ||
      !/\bdelimitation\b/i.test(title) ||
      !/\b(?:bill|bills|amendment|parliament|lok sabha|rajya sabha|gazette)\b/i.test(title)
    )
      return [];
    try {
      const url = new URL(link);
      if (
        url.origin !== 'https://newsonair.gov.in' ||
        url.username ||
        url.password ||
        url.pathname === '/'
      )
        return [];
      url.search = '';
      url.hash = '';
      if (url.href === DELIMITATION_SITTING_NEWS) return [];
      return [{ title, publishedAt, url: url.href }];
    } catch {
      return [];
    }
  });
}

async function fetchCoverage(now: Date): Promise<Coverage> {
  const response = await fetch(COVERAGE_FEED, {
    headers: { Accept: 'application/rss+xml, application/xml' },
    redirect: 'error',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Akashvani feed returned HTTP ${response.status}`);
  const body = await response.text();
  if (body.length > 1_000_000) throw new Error('Akashvani response exceeds the expected size');
  return parseDelimitationCoverage(body, now);
}

export async function readDelimitationParliament(): Promise<{
  parliament: Parliament;
  coverage: Coverage;
}> {
  if (!isSupabaseConfigured || !isUsingServiceRole) return { parliament: unchecked, coverage: [] };
  try {
    const { data, error } = await supabase
      .from('data_sources')
      .select('metadata')
      .eq('id', SOURCE_ID)
      .eq('is_active', true)
      .maybeSingle();
    if (error) return { parliament: unavailable, coverage: [] };
    return {
      parliament: data?.metadata?.parliament ?? unchecked,
      coverage: data?.metadata?.coverage ?? [],
    };
  } catch {
    return { parliament: unavailable, coverage: [] };
  }
}

export const delimitationParliamentMonitor: FastifyPluginAsync = async (app) => {
  if (!isProductionLikeRuntime() || !isSupabaseConfigured || !isUsingServiceRole) return;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;
  const tick = () => {
    if (running) return;
    running = (async () => {
      const { data, error } = await supabase
        .from('data_sources')
        .select('metadata,updated_at')
        .eq('id', SOURCE_ID)
        .eq('is_active', true)
        .maybeSingle();
      if (error || !data) return;
      const now = new Date();
      const lastAttempt = Date.parse(data.metadata?.last_attempt_at ?? '');
      const interval = parliamentCheckInterval(now);
      if (now.getTime() - lastAttempt < interval) return;
      const previous: Parliament = data.metadata?.parliament ?? unchecked;
      const [official, news] = await Promise.allSettled([
        Promise.all(bills.map((bill) => fetchBillRecords(bill.query))).then((results) =>
          parseParliamentMilestones(results.flat(), indiaDate(now)),
        ),
        fetchCoverage(now),
      ]);
      let parliament = { ...previous, status: 'unavailable' } as Parliament;
      if (official.status === 'fulfilled') {
        const milestones = new Map(previous.milestones.map((event) => [event.id, event]));
        for (const event of official.value) milestones.set(event.id, event);
        parliament = {
          checkedAt: now.toISOString(),
          status: 'checked',
          milestones: [...milestones.values()],
        };
      } else {
        app.log.warn(
          { err: official.reason },
          'Could not refresh delimitation bills from Parliament',
        );
      }
      const previousCoverage: Coverage = data.metadata?.coverage ?? [];
      const articles = new Map(previousCoverage.map((article) => [article.url, article]));
      if (news.status === 'fulfilled') {
        for (const article of news.value) articles.set(article.url, article);
      } else {
        app.log.warn(
          { err: news.reason },
          'Could not refresh delimitation coverage from Akashvani',
        );
      }
      const coverage = [...articles.values()]
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        .slice(0, 12);
      const saved = await supabase
        .from('data_sources')
        .update({
          metadata: { ...data.metadata, last_attempt_at: now.toISOString(), parliament, coverage },
          updated_at: new Date().toISOString(),
        })
        .eq('id', SOURCE_ID)
        .eq('updated_at', data.updated_at);
      if (saved.error) throw saved.error;
    })()
      .catch((err) => app.log.warn({ err }, 'Delimitation Parliament check did not save'))
      .finally(() => {
        running = undefined;
      });
  };
  app.addHook('onReady', async () => {
    tick();
    timer = setInterval(tick, 5 * MINUTE);
    timer.unref();
  });
  app.addHook('onClose', async () => {
    if (timer) clearInterval(timer);
    await running;
  });
};
