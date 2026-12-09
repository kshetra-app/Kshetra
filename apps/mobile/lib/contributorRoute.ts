import type { Href } from 'expo-router';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function contributorRoute(identity: {
  userId?: string | null;
  pageId?: string | null;
  partyId?: string | null;
  organizationName?: string | null;
}): Href | undefined {
  if (identity.partyId) return { pathname: '/parties/[id]', params: { id: identity.partyId } };
  if (identity.pageId) return { pathname: '/pages/[id]', params: { id: identity.pageId } } as Href;
  if (!identity.organizationName && identity.userId && UUID.test(identity.userId)) {
    return { pathname: '/user/[userId]', params: { userId: identity.userId } };
  }
  return undefined;
}
