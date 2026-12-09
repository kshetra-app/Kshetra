import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { searchPeople, type DirectoryPerson } from './peopleDirectory';

type Results = {
  key: string;
  people: DirectoryPerson[];
  nextOffset: number | null;
  status: 'loading' | 'ready' | 'error' | 'loadingMore' | 'moreError';
};

const EMPTY = { people: [], nextOffset: null } satisfies Pick<Results, 'people' | 'nextOffset'>;

export function usePeopleSearch(query: string, viewerId: string | undefined, enabled: boolean, browse = false) {
  const term = query.trim();
  const eligible = Boolean(enabled && viewerId && (term.length >= 2 || (browse && term.length === 0)));
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify([viewerId, term, revision, eligible]);
  const [results, setResults] = useState<Results>();
  const pending = useRef<AbortController | null>(null);

  const runSearch = useCallback(async (offset: number) => {
    const request = new AbortController();
    pending.current = request;
    setResults((previous) => offset && previous?.key === key
      ? { ...previous, status: 'loadingMore' }
      : { key, ...EMPTY, status: 'loading' });
    try {
      const page = await searchPeople(term, offset, request.signal);
      if (request.signal.aborted) return;
      setResults((previous) => {
        const existing = offset && previous?.key === key ? previous.people : [];
        const seen = new Set(existing.map((person) => person.id));
        return {
          key,
          people: [...existing, ...page.people.filter((person) => !seen.has(person.id))],
          nextOffset: page.nextOffset,
          status: 'ready',
        };
      });
    } catch {
      if (!request.signal.aborted) {
        setResults((previous) => offset && previous?.key === key
          ? { ...previous, status: 'moreError' }
          : { key, ...EMPTY, status: 'error' });
      }
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, [key, term]);

  useLayoutEffect(() => {
    if (!eligible) {
      setResults(undefined);
      return;
    }
    setResults({ key, ...EMPTY, status: 'loading' });
    const timer = setTimeout(() => void runSearch(0), 250);
    return () => {
      clearTimeout(timer);
      pending.current?.abort();
      pending.current = null;
    };
  }, [eligible, key, runSearch]);

  const current = eligible && results?.key === key ? results : undefined;
  return {
    people: current?.people ?? EMPTY.people,
    status: current?.status ?? (eligible ? 'loading' : 'idle'),
    hasMore: current?.nextOffset != null,
    retry: () => setRevision((value) => value + 1),
    loadMore: () => {
      if (current?.nextOffset != null && !pending.current) void runSearch(current.nextOffset);
    },
  };
}
