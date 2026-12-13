import type { FastifyInstance } from 'fastify';
import {
  getEnvironmentConfig,
  LEGACY_SYNTHETIC_CIVIC_ISSUE_IDS,
  LEGACY_SYNTHETIC_POST_IDS,
  STATES,
  shareAppPath,
} from '@kshetra/shared';
import { isPublicSupabaseConfigured, publicSupabase } from '../lib/supabase';
import { publicWebService } from '../services/publicWebService';

interface SharePage {
  label: string;
  title: string;
  summary?: string;
  context?: string;
  browserPath?: string;
  imagePath?: string;
  sections?: {
    title: string;
    facts: { label: string; value: string; detail?: string }[];
    sourceUrl?: string;
  }[];
}

const labels: Record<string, string> = {
  post: 'Community post',
  short: 'Short video',
  live: 'Live & replays',
  issue: 'Civic report',
  constituency: 'Constituency',
  legislator: 'Election profile',
  representative: 'Representative',
  member: 'Member profile',
  party: 'Political party',
  page: 'Organization page',
};

const colours: Record<string, string> = {
  post: '#123664',
  short: '#35205F',
  live: '#35205F',
  issue: '#06504F',
  constituency: '#753505',
  legislator: '#753505',
  representative: '#263F58',
};

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ??
      character,
  );
const text = (value: unknown, limit = 320) =>
  typeof value === 'string'
    ? Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, limit).join('')
    : '';

function place(value: unknown) {
  const code = text(value, 8);
  return STATES[code]?.name ?? '';
}

const numbers = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const dates = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const recordedNumber = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? numbers.format(value)
    : undefined;

function sourceLink(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function dateLabel(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dates.format(date) : undefined;
}

interface CandidateResult {
  name: string;
  party?: string;
  votes?: number;
  voteShare?: number;
}

interface SharePoll {
  question: string;
  total_votes: number;
  is_closed: boolean;
  expires_at?: string;
  poll_options?: { label: string; sort_order: number }[];
}

interface ContestResult {
  year: number;
  constituencyName?: string;
  electionType?: string;
  winner?: CandidateResult;
  firstRunnerUp?: CandidateResult;
  secondRunnerUp?: CandidateResult;
  marginWinnerToRunnerUp1?: number;
  totalValidVotes?: number;
  resultSourceUrl?: string;
}

interface ConstituencyRecord {
  name: string;
  district?: string;
  stateCode: string;
  currentMLA?: string;
  currentParty?: string;
  electoralStatistics?: {
    year: number;
    registeredElectors?: number;
    votesPolled?: number;
    turnoutPercent?: number;
    sourceUrl?: string;
  };
}

export async function readConstituencyShare(
  app: FastifyInstance,
  id: string,
): Promise<SharePage | null> {
  const match = /^([A-Z]{2})-AC-0*(\d{1,3})$/i.exec(id);
  if (!match || Number(match[2]) < 1) return null;
  const state = match[1].toUpperCase();
  const path = `/api/v1/states/${state}/constituencies/${Number(match[2])}`;
  const [detail, archive] = await Promise.all([
    app.inject({ method: 'GET', url: path }),
    app.inject({ method: 'GET', url: `${path}/podium` }),
  ]);
  if (detail.statusCode === 404) return null;
  if (detail.statusCode !== 200) throw new Error('Constituency unavailable');
  const record = detail.json<ConstituencyRecord>();
  if (!record.name) return null;
  const contests = archive.statusCode === 200 ? archive.json<ContestResult[]>() : [];
  const normalize = (value: string) => value.trim().toLocaleLowerCase('en-IN');
  const latest = contests
    .filter(
      (contest) =>
        contest.winner?.name &&
        Number.isInteger(contest.year) &&
        (!contest.constituencyName ||
          normalize(contest.constituencyName) === normalize(record.name)),
    )
    .sort(
      (left, right) =>
        right.year - left.year ||
        Number(right.electionType === 'BYPOLL') - Number(left.electionType === 'BYPOLL'),
    )[0];
  const sections: NonNullable<SharePage['sections']> = [];
  if (record.currentMLA) {
    sections.push({
      title: 'Representation',
      facts: [
        {
          label: 'Current MLA',
          value: record.currentMLA,
          detail: record.currentParty || undefined,
        },
      ],
    });
  }
  if (latest) {
    const candidates = [
      ['Winner', latest.winner],
      ['Runner-up', latest.firstRunnerUp],
      ['Third place', latest.secondRunnerUp],
    ] as const;
    const facts = candidates.flatMap(([label, candidate]) => {
      if (!candidate?.name) return [];
      const votes = recordedNumber(candidate.votes);
      const share = recordedNumber(candidate.voteShare);
      return [
        {
          label,
          value: candidate.name,
          detail: [
            candidate.party,
            votes && `${votes} votes`,
            candidate.voteShare != null && candidate.voteShare <= 100 && share ? `${share}%` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        },
      ];
    });
    const totals = [
      { label: 'Winning margin', value: recordedNumber(latest.marginWinnerToRunnerUp1) },
      { label: 'Valid votes', value: recordedNumber(latest.totalValidVotes) },
    ];
    sections.push({
      title: `${latest.year} ${latest.electionType === 'BYPOLL' ? 'Assembly by-election' : 'Assembly election'}`,
      facts: [...facts, ...totals.flatMap(({ label, value }) => (value ? [{ label, value }] : []))],
      sourceUrl: latest.resultSourceUrl,
    });
  }
  const electoral = record.electoralStatistics;
  if (electoral) {
    const turnout =
      electoral.turnoutPercent != null && electoral.turnoutPercent <= 100
        ? recordedNumber(electoral.turnoutPercent)
        : undefined;
    const facts = [
      { label: 'Registered electors', value: recordedNumber(electoral.registeredElectors) },
      { label: 'Votes polled', value: recordedNumber(electoral.votesPolled) },
      { label: 'Turnout', value: turnout ? `${turnout}%` : undefined },
    ].flatMap(({ label, value }) => (value ? [{ label, value }] : []));
    if (facts.length)
      sections.push({
        title: `${electoral.year} voter participation`,
        facts,
        sourceUrl: electoral.sourceUrl,
      });
  }
  return {
    label: `Assembly constituency ${Number(match[2])}`,
    title: record.name,
    context: [record.district, place(record.stateCode)].filter(Boolean).join(' · '),
    sections,
  };
}

async function readSharePage(kind: string, id: string): Promise<SharePage | null> {
  const label = labels[kind];
  if (kind === 'member')
    return {
      label,
      title: 'View this member',
      summary: 'Sign in to see the profile and the content available to you.',
    };
  if (kind === 'legislator')
    return {
      label,
      title: 'View the election profile',
      summary: 'Open the app for the selected candidate, election and available disclosures.',
    };
  if (kind === 'representative') {
    const person = await publicWebService.getRepresentativeProfile(id);
    return person
      ? { label, title: person.name, browserPath: `/public/representatives/${id}` }
      : { label, title: 'View the representative' };
  }
  if (!isPublicSupabaseConfigured) throw new Error('Public share data unavailable');
  if (kind === 'page') {
    const { data, error } = await publicSupabase
      .from('pages')
      .select('title,handle,bio')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data
      ? {
          label,
          title: text(data.title, 160),
          context: `@${text(data.handle, 60)}`,
          summary: text(data.bio),
        }
      : null;
  }
  if (kind === 'party') {
    const { data, error } = await publicSupabase
      .from('political_organizations')
      .select('name,short_name')
      .eq('id', id)
      .eq('org_type', 'political_party')
      .maybeSingle();
    if (error) throw error;
    return data ? { label, title: text(data.name, 160), context: text(data.short_name, 30) } : null;
  }
  if (kind === 'post') {
    if (LEGACY_SYNTHETIC_POST_IDS.some((value) => value === id)) return null;
    const { data, error } = await publicSupabase
      .from('feed_posts_with_publisher')
      .select(
        'content,state_code,type,publisher_title,created_at,polls(question,total_votes,is_closed,expires_at,poll_options(label,sort_order))',
      )
      .eq('id', id)
      .eq('is_deleted', false)
      .in('review_status', ['approved', 'previously_published'])
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const poll = (Array.isArray(data.polls) ? data.polls[0] : data.polls) as SharePoll | undefined;
    const content = text(data.content, 1800);
    const heading = content.match(/^.{18,180}?[.!?।][”’"']?(?=\s|$)/u)?.[0] || text(content, 180);
    const pollTitle = poll && text(poll.question, 200);
    const voteTotal = recordedNumber(poll?.total_votes);
    const closes = dateLabel(poll?.expires_at);
    return {
      label: data.type === 'poll' ? 'Community poll' : label,
      title: pollTitle || heading || label,
      summary:
        pollTitle === content
          ? undefined
          : pollTitle
            ? content
            : content.slice(heading.length).trimStart(),
      context: [text(data.publisher_title, 80), place(data.state_code), dateLabel(data.created_at)]
        .filter(Boolean)
        .join(' · '),
      sections:
        Array.isArray(poll?.poll_options) && poll.poll_options.length
          ? [
              {
                title: 'Poll choices',
                facts: poll.poll_options
                  .slice()
                  .sort((left, right) => left.sort_order - right.sort_order)
                  .map(({ label: option }, index) => ({
                    label: String(index + 1),
                    value: text(option, 200),
                  })),
              },
              ...(voteTotal || closes || poll.is_closed
                ? [
                    {
                      title: 'Participation',
                      facts: [
                        ...(voteTotal ? [{ label: 'Votes recorded', value: voteTotal }] : []),
                        ...(poll.is_closed
                          ? [{ label: 'Status', value: 'Closed' }]
                          : closes
                            ? [{ label: 'Closes', value: closes }]
                            : []),
                      ],
                    },
                  ]
                : []),
            ]
          : undefined,
    };
  }
  if (kind === 'issue') {
    if (LEGACY_SYNTHETIC_CIVIC_ISSUE_IDS.some((value) => value === id)) return null;
    const { data, error } = await publicSupabase
      .from('civic_issues')
      .select('title,description,category,state_code,status,created_at,updated_at')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      label,
      title: text(data.title, 160),
      summary: text(data.description, 1400),
      context: [
        text(data.category, 40).replaceAll('_', ' '),
        place(data.state_code),
        dateLabel(data.created_at),
      ]
        .filter(Boolean)
        .join(' · '),
      sections: data.status
        ? [
            {
              title: 'Report progress',
              facts: [
                {
                  label: 'Recorded status',
                  value:
                    data.status === 'acknowledged'
                      ? 'Acknowledgment on record'
                      : text(data.status, 40).replaceAll('_', ' '),
                  detail: dateLabel(data.updated_at),
                },
              ],
            },
          ]
        : undefined,
    };
  }
  if (kind === 'short') {
    const { data, error } = await publicSupabase
      .from('political_shorts')
      .select('title,description,state_code,uploaded_by,video_url,duration,created_at')
      .eq('id', id)
      .eq('status', 'approved')
      .maybeSingle();
    if (error) throw error;
    if (!data?.uploaded_by || data.video_url !== `${data.uploaded_by}/${id}.mp4`) return null;
    return {
      label,
      title: text(data.title, 160),
      summary: text(data.description, 900),
      context: [
        place(data.state_code),
        dateLabel(data.created_at),
        Number.isInteger(data.duration) && data.duration > 0
          ? `${Math.floor(data.duration / 60)}:${String(data.duration % 60).padStart(2, '0')}`
          : undefined,
      ]
        .filter(Boolean)
        .join(' · '),
      imagePath: `/api/v1/shorts/${id}/thumbnail`,
    };
  }
  return null;
}

export function renderPublicSharePage(
  page: SharePage,
  appPath: string,
  origin: string,
  palette: string,
) {
  const title = escape(`${page.title} · Poligram`);
  const details = page.sections
    ?.slice(0, 2)
    .flatMap(({ facts }) => facts.slice(0, 2))
    .map(({ label, value }) => `${label} — ${value}`);
  const description = escape(
    text(
      page.summary || [page.context, ...(details ?? [])].filter(Boolean).join(' · ') || page.label,
      320,
    ),
  );
  const imageUrl = page.imagePath ? escape(`${origin}${page.imagePath}`) : undefined;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
<meta property="og:site_name" content="Poligram"><meta property="og:type" content="website">
${imageUrl ? `<meta property="og:image" content="${imageUrl}"><meta name="twitter:card" content="summary_large_image">` : ''}
<style>
*{box-sizing:border-box}body{margin:0;background:#edf3f4;color:#142b40;font:1rem/1.55 system-ui,sans-serif}
main{margin:clamp(1rem,8vh,5rem) auto;max-width:40rem;padding:0 1rem}article{overflow:hidden;background:#fff;border-radius:1.6rem;box-shadow:0 14px 52px #203c5124}
header{background:${palette};padding:clamp(1.4rem,6vw,2.5rem);color:#fff;border-top:.5rem solid #ffc276}
strong{font-size:1.2rem}header p{margin:1rem 0 .25rem;color:#ffdaaf;font-weight:700}
h1{font-size:clamp(1.7rem,6vw,2.8rem);line-height:1.2;margin:0;overflow-wrap:anywhere}
section{padding:1.45rem clamp(1.4rem,6vw,2.5rem)}section p{margin:0 0 1rem;overflow-wrap:anywhere}
.context{font-size:.92rem;color:#4a6073}img{display:block;width:100%;height:clamp(11rem,40vh,19rem);object-fit:contain;background:${palette}}
.facts{border-top:1px solid #dce6ec;padding-top:1rem;margin-bottom:1.3rem}
.facts h2{font-size:1.05rem;color:${palette};margin:0 0 .65rem}.facts dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));gap:.55rem;margin:0 0 .6rem}
.facts dl div{border-radius:.64rem;background:#eef4f6;padding:.62rem .8rem}.facts dt{font-size:.82rem;font-weight:650;color:#405972}.facts dd{font-size:1rem;font-weight:750;margin:.15rem 0 0}
.facts small{display:block;color:#405972;font-weight:500}
.actions{display:flex;flex-wrap:wrap;gap:.75rem}a{color:#123664}.open{display:inline-block;background:${palette};color:white;text-decoration:none;padding:.65rem 1rem;border-radius:.6rem;font-weight:700}
.explore{padding:.65rem .35rem}a:focus-visible{outline:.2rem solid #98602a;outline-offset:.2rem}
</style></head>
<body><main><article><header><strong>Poligram</strong><p>${escape(page.label)}</p><h1 dir="auto">${escape(page.title)}</h1></header>
${page.imagePath ? `<img alt="" src="${escape(page.imagePath)}">` : ''}
<section>${page.context ? `<p class="context" dir="auto">${escape(page.context)}</p>` : ''}
${page.summary ? `<p dir="auto">${escape(page.summary)}</p>` : ''}
${
  page.sections
    ?.map(({ title: sectionTitle, facts, sourceUrl }) => {
      const link = sourceLink(sourceUrl);
      return `<div class="facts"><h2>${escape(sectionTitle)}</h2><dl>${facts.map(({ label, value, detail }) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}${detail ? `<small>${escape(detail)}</small>` : ''}</dd></div>`).join('')}</dl>${link ? `<a href="${escape(link)}">Read the source</a>` : ''}</div>`;
    })
    .join('') ?? ''
}
<div class="actions"><a class="open" href="kshetra:///${escape(appPath)}">Open in app</a>
${page.browserPath ? `<a class="explore" href="${escape(page.browserPath)}">Explore in browser</a>` : ''}
<a class="explore" href="/join">Get the app</a></div></section></article></main></body></html>`;
}

export async function sharePageRoutes(app: FastifyInstance) {
  app.get<{ Params: { kind: string; id: string }; Querystring: { contest?: string } }>(
    '/share/:kind/:id',
    async (request, reply) => {
      const { kind, id } = request.params;
      const appPath = shareAppPath(kind, id, request.query.contest);
      const env = getEnvironmentConfig(
        process.env.APP_ENV ?? process.env.RAILWAY_ENVIRONMENT_NAME ?? process.env.NODE_ENV,
      );
      const safeHeaders = reply
        .header('Cache-Control', 'no-store')
        .header('X-Robots-Tag', 'noindex, nofollow')
        .header(
          'Content-Security-Policy',
          `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' ${new URL(env.supabaseUrl).origin}; base-uri 'none'; frame-ancestors 'none'`,
        )
        .header('Referrer-Policy', 'no-referrer')
        .type('text/html; charset=utf-8');
      if (!appPath) return safeHeaders.code(404).send('<h1>Share link unavailable</h1>');
      try {
        let page: SharePage | null;
        if (kind === 'live') {
          const result = await app.inject({ method: 'GET', url: `/api/v1/lmx/live/${id}` });
          if (result.statusCode >= 500) throw new Error('Live availability could not be checked');
          const live = result.statusCode === 200 ? result.json() : null;
          page =
            live?.visibility_mode === 'public' &&
            ['cleared', 'bypassed'].includes(live.buffer_state) &&
            ['live', 'ended', 'archived'].includes(live.status)
              ? {
                  label: live.status === 'live' ? 'Live broadcast' : 'Broadcast replay',
                  title: text(live.title, 160) || labels.live,
                  context: [place(live.state_code), text(live.reporter_name, 80)]
                    .filter(Boolean)
                    .join(' · '),
                }
              : null;
        } else if (kind === 'constituency') {
          page = await readConstituencyShare(app, id);
        } else {
          page = await readSharePage(kind, id);
        }
        if (!page) return safeHeaders.code(404).send('<h1>Shared item unavailable</h1>');
        return safeHeaders.send(
          renderPublicSharePage(page, appPath, env.apiBaseUrl, colours[kind] ?? '#263F58'),
        );
      } catch (error) {
        request.log.warn({ err: error, kind }, 'Share page data unavailable');
        return safeHeaders
          .code(503)
          .send('<h1>Poligram is temporarily unable to load this share.</h1>');
      }
    },
  );
}
