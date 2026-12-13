const idPattern = /^[a-z0-9][a-z0-9_-]{0,119}$/i;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const SHARE_KINDS = [
  'post',
  'short',
  'live',
  'issue',
  'constituency',
  'legislator',
  'representative',
  'member',
  'party',
  'page',
] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

export function shareAppPath(kind: string, id: string, contest?: string): string | undefined {
  if (!idPattern.test(id)) return undefined;
  const key = encodeURIComponent(id);
  switch (kind) {
    case 'post':
      return uuidPattern.test(id) ? `feed?postId=${key}` : undefined;
    case 'short':
      return uuidPattern.test(id) ? `shorts?shortId=${key}` : undefined;
    case 'live':
      return uuidPattern.test(id) ? `live/${key}` : undefined;
    case 'issue':
      return uuidPattern.test(id) ? `issue/${key}` : undefined;
    case 'member':
      return uuidPattern.test(id) ? `user/${key}` : undefined;
    case 'party':
      return `parties/${key}`;
    case 'page':
      return uuidPattern.test(id) ? `pages/${key}` : undefined;
    case 'representative':
      return `representative/${key}`;
    case 'constituency':
      return /^[a-z]{2}-AC-\d{1,3}$/i.test(id) ? `constituency/${key}` : undefined;
    case 'legislator':
      return /^(?:[a-z]{2}-AC-\d{1,3}|MLA_[a-z]{2}_(?:\d{4}_)?\d{1,3})(?:_W|_RU1|_RU2)?$/i.test(id)
        ? `legislator/${key}${contest === 'by-election' || contest === 'general' ? `?contestType=${contest}` : ''}`
        : undefined;
    default:
      return undefined;
  }
}
