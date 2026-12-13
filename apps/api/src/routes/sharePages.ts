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
}

const labels: Record<string, string> = {
  post: 'Community post',
  short: 'Poligram Short',
  live: 'Live & replays',
  issue: 'Civic report',
  constituency: 'Constituency',
  legislator: 'Election profile',
  representative: 'Representative',
  member: 'Member profile',
  party: 'Political party',
  page: 'Poligram Page',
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

async function readSharePage(kind: string, id: string): Promise<SharePage | null> {
  const label = labels[kind];
  if (kind === 'member')
    return {
      label,
      title: 'View this member on Poligram',
      summary: 'Sign in to see the profile and the content available to you.',
    };
  if (kind === 'legislator')
    return {
      label,
      title: 'View the election profile on Poligram',
      summary: 'Open Poligram for the selected candidate, election and available disclosures.',
    };
  if (kind === 'representative') {
    const person = await publicWebService.getRepresentativeProfile(id);
    return person
      ? { label, title: person.name, browserPath: `/public/representatives/${id}` }
      : { label, title: 'View the representative on Poligram' };
  }
  if (kind === 'constituency') {
    const record = await publicWebService.getConstituencyProfile(id);
    if (!record) return null;
    return {
      label,
      title: record.name,
      context: [record.districtName, place(record.stateCode)].filter(Boolean).join(' · '),
      summary: record.currentRepresentative?.name,
      browserPath: `/public/constituency/${id}`,
    };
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
      .select('content,state_code,type,publisher_title')
      .eq('id', id)
      .eq('is_deleted', false)
      .in('review_status', ['approved', 'previously_published'])
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      label: data.type === 'poll' ? 'Community poll' : label,
      title: text(data.content, 120) || label,
      summary: text(data.content).length > 120 ? text(data.content) : undefined,
      context: [text(data.publisher_title, 80), place(data.state_code)].filter(Boolean).join(' · '),
    };
  }
  if (kind === 'issue') {
    if (LEGACY_SYNTHETIC_CIVIC_ISSUE_IDS.some((value) => value === id)) return null;
    const { data, error } = await publicSupabase
      .from('civic_issues')
      .select('title,description,category,state_code')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      label,
      title: text(data.title, 160),
      summary: text(data.description),
      context: [text(data.category, 40).replaceAll('_', ' '), place(data.state_code)]
        .filter(Boolean)
        .join(' · '),
    };
  }
  if (kind === 'short') {
    const { data, error } = await publicSupabase
      .from('political_shorts')
      .select('title,description,state_code,uploaded_by,video_url')
      .eq('id', id)
      .eq('status', 'approved')
      .maybeSingle();
    if (error) throw error;
    if (!data?.uploaded_by || data.video_url !== `${data.uploaded_by}/${id}.mp4`) return null;
    return {
      label,
      title: text(data.title, 160),
      summary: text(data.description),
      context: place(data.state_code),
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
  const description = escape(page.summary || page.context || page.label);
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
.actions{display:flex;flex-wrap:wrap;gap:.75rem}a{color:#123664}.open{display:inline-block;background:${palette};color:white;text-decoration:none;padding:.65rem 1rem;border-radius:.6rem;font-weight:700}
.explore{padding:.65rem .35rem}a:focus-visible{outline:.2rem solid #98602a;outline-offset:.2rem}
</style></head>
<body><main><article><header><strong>Poligram</strong><p>${escape(page.label)}</p><h1 dir="auto">${escape(page.title)}</h1></header>
${page.imagePath ? `<img alt="" src="${escape(page.imagePath)}">` : ''}
<section>${page.context ? `<p class="context" dir="auto">${escape(page.context)}</p>` : ''}
${page.summary ? `<p dir="auto">${escape(page.summary)}</p>` : ''}
<div class="actions"><a class="open" href="kshetra:///${escape(appPath)}">Open in Poligram</a>
${page.browserPath ? `<a class="explore" href="${escape(page.browserPath)}">Explore in browser</a>` : ''}
<a class="explore" href="/join">Get Poligram</a></div></section></article></main></body></html>`;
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
                  label: live.status === 'live' ? 'Live on Poligram' : 'Poligram replay',
                  title: text(live.title, 160) || labels.live,
                  context: [place(live.state_code), text(live.reporter_name, 80)]
                    .filter(Boolean)
                    .join(' · '),
                }
              : null;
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
