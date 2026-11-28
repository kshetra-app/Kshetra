import type { FeedScope } from './feedTypes';

export function resolveCommunityScope(scope: FeedScope, stateCode: string, acNo?: number): FeedScope {
  if (stateCode === 'IN') return 'national';
  return scope === 'constituency' && !acNo ? 'state' : scope;
}

export function getFeedReadScope(scope: FeedScope, stateCode: string, constituencyId?: string) {
  return {
    stateCode: scope === 'national' ? 'IN' : stateCode,
    constituencyId: scope === 'constituency' && stateCode !== 'IN' ? constituencyId ?? null : null,
  };
}
