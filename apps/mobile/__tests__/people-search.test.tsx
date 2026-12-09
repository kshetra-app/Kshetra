import { act, renderHook } from '@testing-library/react-native';
import { searchPeople } from '../lib/peopleDirectory';
import { usePeopleSearch } from '../lib/usePeopleSearch';

jest.mock('../lib/peopleDirectory', () => ({ searchPeople: jest.fn() }));
const search = jest.mocked(searchPeople);

function page(id: string, nextOffset: number | null = null) {
  return { people: [{ id, displayName: id, avatarUrl: null, role: 'citizen', isVerified: false }], nextOffset };
}

async function debounce() {
  await act(async () => { jest.advanceTimersByTime(250); });
}

beforeEach(() => {
  search.mockReset();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('ignores superseded name searches and clears results when the viewer changes', async () => {
  let finishPrevious!: (result: ReturnType<typeof page>) => void;
  search.mockImplementationOnce(() => new Promise((resolve) => { finishPrevious = resolve; }));
  search.mockResolvedValueOnce(page('Vindyavasini'));
  const { result, rerender } = renderHook(
    ({ query, viewer }: { query: string; viewer?: string }) => usePeopleSearch(query, viewer, true),
    { initialProps: { query: 'Preetham', viewer: 'member-a' } },
  );
  await debounce();
  const firstSignal = search.mock.calls[0][2];
  rerender({ query: 'Vindy', viewer: 'member-a' });
  await debounce();
  await act(async () => { finishPrevious(page('Preetham')); });
  expect(firstSignal.aborted).toBe(true);
  expect(result.current.people.map((person) => person.id)).toEqual(['Vindyavasini']);
  rerender({ query: 'Vindy', viewer: undefined });
  await debounce();
  expect(result.current.people).toEqual([]);
  expect(search).toHaveBeenCalledTimes(2);
});

test('keeps the first page when the next page fails and can retry it', async () => {
  search.mockResolvedValueOnce(page('first', 20));
  search.mockRejectedValueOnce(new Error('Network unavailable'));
  search.mockResolvedValueOnce(page('second'));
  const { result } = renderHook(() => usePeopleSearch('name', 'member', true));
  await debounce();
  await act(async () => { result.current.loadMore(); });
  expect(result.current.status).toBe('moreError');
  expect(result.current.people.map((person) => person.id)).toEqual(['first']);
  await act(async () => { result.current.loadMore(); });
  expect(result.current.people.map((person) => person.id)).toEqual(['first', 'second']);
  expect(result.current.hasMore).toBe(false);
});

test('browses People before typing and keeps the message picker name-only', async () => {
  search.mockResolvedValueOnce(page('discoverable-contributor'));
  const { result, rerender } = renderHook(
    ({ browse, query }: { browse: boolean; query: string }) => usePeopleSearch(query, 'member', true, browse),
    { initialProps: { browse: false, query: '' } },
  );
  await debounce();
  expect(search).not.toHaveBeenCalled();
  rerender({ browse: true, query: '' });
  await debounce();
  expect(search).toHaveBeenCalledWith('', 0, expect.any(AbortSignal));
  expect(result.current.people.map((person) => person.id)).toEqual(['discoverable-contributor']);
  rerender({ browse: true, query: 'p' });
  await debounce();
  expect(result.current.people).toEqual([]);
  expect(search).toHaveBeenCalledTimes(1);
});
