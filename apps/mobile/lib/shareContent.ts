import type { TFunction } from 'i18next';
import { shareAppPath, type ShareKind } from '@kshetra/shared';
import { API_BASE_URL } from './constants';
import { getLocalizedStateName } from './seedTranslations';
import type { Post } from './feedTypes';
import type { CivicIssue } from './civicTypes';

export type ShareTheme = 'conversation' | 'video' | 'civic' | 'election' | 'identity' | 'news';

export interface ShareCard {
  theme: ShareTheme;
  label: string;
  title: string;
  context?: string;
  summary?: string;
  facts?: readonly { label: string; value: string }[];
  image?: string | null;
  source?: string;
  sourceUrl?: string;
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

export function shareMessage(card: ShareCard) {
  return [
    `Poligram · ${card.label}`,
    card.title,
    card.context,
    card.summary,
    ...(card.facts ?? []).map(({label, value}) => `${label} — ${value}`),
    card.source,
    '',
    card.url,
    card.sourceUrl,
  ].filter((section) => section !== undefined).join('\n');
}

export function makePostShare(post: Post, t: TFunction, language: string): ShareCard | undefined {
  const url = publicShareUrl('post', post.id);
  if (!url || post.isDeleted || (post.syncStatus && post.syncStatus !== 'SYNCED')) return;
  const kind = t(`postCard.${post.poll ? 'poll' : post.type}`, { defaultValue: t('tabs.feed') });
  const body = post.content.replace(/\s+/gu, ' ').trim();
  const lead = post.poll?.question || body.match(/^.{18,100}?[.!?।](?=\s|$)/u)?.[0] || body;
  const title = shareExcerpt(lead, 100);
  const remainder = title.endsWith('…') ? body.slice(title.length - 1).trimStart() : body.slice(title.length).trimStart();
  return {
    label: kind,
    theme: 'conversation',
    title: title || kind,
    context: [post.author.displayName, sharePlace(post.stateCode, language, post.constituencyName), shareDate(post.createdAt, language)].filter(Boolean).join(' · '),
    summary: post.poll
      ? post.poll.options.map(({ label }) => label).join('  /  ')
      : shareExcerpt(remainder, 250),
    facts: post.poll ? [{
      label: t('screenLabels.BroadcastPollCard.value1Votes', { value1: new Intl.NumberFormat(language).format(post.poll.totalVotes) }),
      value: t(post.poll.isClosed ? 'pollCard.closed' : 'pollCard.castVote', { defaultValue: post.poll.isClosed ? 'Closed' : 'Vote' }),
    }] : undefined,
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
    summary: shareExcerpt(issue.description, 240),
    context: [sharePlace(issue.stateCode, language, issue.constituencyName), shareDate(issue.updatedAt, language)].filter(Boolean).join(' · '),
    facts: [{ label: t('reportIssue.status', { defaultValue: 'Status' }), value: t(`content.issueStatus.${issue.status}`) }],
  };
}
