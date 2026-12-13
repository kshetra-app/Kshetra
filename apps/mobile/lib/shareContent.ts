import type { TFunction } from 'i18next';
import { shareAppPath, type ConstituencyElectoralStatistics, type ShareKind } from '@kshetra/shared';
import { API_BASE_URL } from './constants';
import { getLocalizedStateName } from './seedTranslations';
import type { Post } from './feedTypes';
import type { CivicIssue } from './civicTypes';
import type { HistoricalPodiumContest } from './historicalPodiumStore';

export type ShareTheme = 'conversation' | 'video' | 'civic' | 'election' | 'identity' | 'news';

export interface ShareCard {
  theme: ShareTheme;
  wordmark?: false;
  label: string;
  title: string;
  context?: string;
  summary?: string;
  facts?: readonly { label: string; value: string; detail?: string }[];
  options?: readonly string[];
  image?: string | null;
  source?: string;
  sourceUrl?: string;
  additionalSourceUrl?: string;
  url: string;
}

export function publicShareUrl(kind: ShareKind, id?: string, contest?: string) {
  if (!id || !shareAppPath(kind, id, contest)) return undefined;
  const query = contest === 'by-election' || contest === 'general' ? `?contest=${contest}` : '';
  return `${API_BASE_URL}/share/${kind}/${encodeURIComponent(id)}${query}`;
}

export function shareExcerpt(input: string | null | undefined, length: number) {
  const clean = input?.replace(/\s+/gu, ' ').trim() ?? '';
  const characters = Array.from(clean);
  if (characters.length <= length) return clean;
  const cut = characters.slice(0, length).join('');
  const boundary = cut.lastIndexOf(' ');
  return `${cut.slice(0, boundary > length * 0.65 ? boundary : cut.length)}…`;
}

export function shareDate(value: string | undefined, language: string) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(date)
    : undefined;
}

export function sharePlace(stateCode: string, language: string, locality?: string | null) {
  return [locality, stateCode && stateCode !== 'IN' ? getLocalizedStateName(stateCode, language, stateCode) : '']
    .filter(Boolean).join(' · ');
}

export function constituencyShare(data: {
  id: string;
  title: string;
  stateCode: string;
  district?: string | null;
  currentRepresentative?: string;
  currentParty?: string | null;
  result?: HistoricalPodiumContest | null;
  participation?: ConstituencyElectoralStatistics | null;
}, t: TFunction, language: string): ShareCard | undefined {
  const url = publicShareUrl('constituency', data.id);
  if (!url) return undefined;
  const { result, participation } = data;
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const voteLabel = (count: number) => t('screenLabels.BroadcastPollCard.value1Votes', { value1: number.format(count) });
  const percentage = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 2 });
  const ratio = (percent: number) => percentage.format(percent / 100);
  const dateLabel = result
    ? t('constituency.electionResult', { year: result.year }) : undefined;
  const localized = language.toLowerCase().split('-')[0];
  const facts: NonNullable<ShareCard['facts']>[number][] = [];
  if (data.currentRepresentative) facts.push({
    label: t('constituency.currentMlaSection'),
    value: data.currentRepresentative,
    detail: data.currentParty || undefined,
  });
  if (result) {
    const candidates = [
      [t('constituency.winner'), result.winner],
      [t('constituency.runnerUp'), result.firstRunnerUp],
      [t('screenLabels.tabs.label3rd'), result.secondRunnerUp],
    ] as const;
    for (const [label, candidate] of candidates) {
      if (!candidate?.name) continue;
      facts.push({
        label,
        value: candidate.localizedNames?.[localized] || candidate.name,
        detail: [
          candidate.party,
          candidate.votes != null ? voteLabel(candidate.votes) : '',
          candidate.voteShare != null && candidate.voteShare >= 0 && candidate.voteShare <= 100 ? ratio(candidate.voteShare) : '',
        ].filter(Boolean).join(' · '),
      });
    }
    if (result.marginWinnerToRunnerUp1 != null) facts.push({
      label: t('constituency.margin'), value: voteLabel(result.marginWinnerToRunnerUp1),
    });
  }
  if (participation) {
    facts.push({
      label: `${t('constituency.totalVoters')} · ${participation.year}`,
      value: number.format(participation.registeredElectors),
    });
    if (participation.turnoutPercent >= 0 && participation.turnoutPercent <= 100) facts.push({
      label: `${t('constituency.turnout')} · ${participation.year}`,
      value: ratio(participation.turnoutPercent),
    });
  }
  return {
    label: t('screenLabels.tabs.acValue1', { value1: data.id.split('-').at(-1) }),
    theme: 'election',
    title: data.title,
    context: [sharePlace(data.stateCode, language, data.district), dateLabel,
      result?.electionType === 'BYPOLL' ? t('electionArchive.byElection') : undefined].filter(Boolean).join(' · '),
    facts,
    source: [result?.resultSourceUrl, participation?.sourceUrl].some((source) => source?.startsWith('https://www.eci.gov.in/'))
      ? 'eci.gov.in' : undefined,
    sourceUrl: result?.resultSourceUrl ?? participation?.sourceUrl,
    additionalSourceUrl: result?.resultSourceUrl ? participation?.sourceUrl : undefined,
    url,
  };
}

export function shareMessage(card: ShareCard, withBrand = true) {
  const heading = [withBrand && card.wordmark !== false ? `Poligram · ${card.label}` : card.label, card.title, card.context]
    .filter(Boolean).join('\n');
  const facts = [
    ...(card.options ?? []).map((option) => `• ${option}`),
    ...(card.facts ?? []).map(({ label, value, detail }) => [`${label} — ${value}`, detail].filter(Boolean).join(' · ')),
  ].join('\n');
  const links = [...new Set([card.url, card.sourceUrl, card.additionalSourceUrl].filter(Boolean))].join('\n');
  return [heading, card.summary, facts, links].filter(Boolean).join('\n\n');
}

export function makePostShare(post: Post, t: TFunction, language: string): ShareCard | undefined {
  const url = publicShareUrl('post', post.id);
  if (!url || post.isDeleted || (post.syncStatus && post.syncStatus !== 'SYNCED')) return;
  const kind = t(`postCard.${post.poll ? 'poll' : post.type}`, { defaultValue: t('tabs.feed') });
  const body = post.content.replace(/\s+/gu, ' ').trim();
  const sentence = body.match(/^.{18,180}?[.!?।][”’"']?(?=\s|$)/u)?.[0];
  const title = shareExcerpt(post.poll?.question || sentence || body, 180);
  const summary = post.poll && post.poll.question.trim() === body
    ? ''
    : sentence && !post.poll ? body.slice(sentence.length).trimStart() : body.length > 180 || post.poll ? body : '';
  const number = new Intl.NumberFormat(language);
  const expires = shareDate(post.poll?.expiresAt, language);
  const votes = post.poll?.totalVotes;
  const attachment = post.media?.find((item) => item.mediaType === 'link' && /^https?:\/\//i.test(item.url));
  return {
    label: kind,
    theme: 'conversation',
    title: title || kind,
    context: [post.author.displayName, sharePlace(post.stateCode, language, post.constituencyName), shareDate(post.createdAt, language)].filter(Boolean).join(' · '),
    summary: shareExcerpt(summary, 460),
    options: post.poll?.options.map(({ label }) => label),
    facts: post.poll ? [
      ...(votes != null ? [{
        label: t('common.votes'),
        value: number.format(votes),
      }] : []),
      ...(post.poll.isClosed ? [{
        label: t('representative.status'), value: t('pollCard.closed'),
      }] : expires ? [{ label: t('pollCard.ends'), value: expires }] : []),
    ] : undefined,
    image: post.media?.find((item) => item.mediaType === 'image' && /^https:\/\//i.test(item.url))?.url,
    sourceUrl: attachment?.url,
    url,
  };
}

export function makeIssueShare(issue: CivicIssue, t: TFunction, language: string): ShareCard | undefined {
  const url = publicShareUrl('issue', issue.id);
  if (!url || (issue.syncStatus && issue.syncStatus !== 'SYNCED')) return;
  return {
    url,
    label: t(`content.issueCategories.${issue.category}`),
    theme: 'civic',
    title: issue.title,
    summary: shareExcerpt(issue.description, 460),
    context: [sharePlace(issue.stateCode, language, issue.constituencyName), shareDate(issue.createdAt, language)].filter(Boolean).join(' · '),
    facts: [
      {
        label: t('representative.status'),
        value: t(issue.status === 'acknowledged' ? 'issueDetail.legacyAcknowledgment' : `content.issueStatus.${issue.status}`),
        detail: issue.updatedAt !== issue.createdAt && shareDate(issue.updatedAt, language)
          ? t('news.lastUpdated', { time: shareDate(issue.updatedAt, language) }) : undefined,
      },
      ...((issue.status === 'resolved' || issue.status === 'closed') && issue.resolutionNote?.trim()
        ? [{ label: t('issueDetail.resolution'), value: shareExcerpt(issue.resolutionNote, 220) }] : []),
    ],
  };
}
