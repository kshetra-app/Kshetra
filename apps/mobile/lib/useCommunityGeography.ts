import { useMemo } from 'react';
import { useActiveStateStore } from '../stores/activeState';
import { useFeedStore } from '../stores/feed';
import { resolveConstituencyForState, useMyConstituencyStore } from '../stores/myConstituency';
import { getUnifiedConstituenciesForState } from './stateDataAdapter';
import { resolveCommunityScope } from './feedReadScope';

export function useCommunityGeography() {
  const stateCode = useActiveStateStore((state) => state.stateCode);
  const requestedScope = useFeedStore((state) => state.scopeFilter);
  const selected = useFeedStore((state) => state.selectedConstituency);
  const home = useMyConstituencyStore((state) => state.home);
  const constituency = useMemo(() =>
    resolveConstituencyForState(stateCode, selected, home, stateCode === 'IN' ? [] : getUnifiedConstituenciesForState(stateCode)),
  [stateCode, selected, home]);
  const scope = resolveCommunityScope(requestedScope, stateCode, constituency?.acNo);
  const constituencyId = constituency ? `${stateCode}-AC-${constituency.acNo}` : undefined;

  return { stateCode, scope, constituency, constituencyId };
}
