import { indiaPrompt, readCabinet, officeAnswer, civicContext } from '../services/civicContext';
jest.mock('../lib/runtimeEnvironment', () => ({ isProductionLikeRuntime: () => true }));
jest.mock('../services/stateData', () => ({
  getConstituencies: (code: string) => (code === 'KA' ? [{ name: 'Seat One' }] : []),
  getAllStatesInfo: () => [
    { code: 'TS', name: 'Telangana' },
    { code: 'KA', name: 'Karnataka' },
  ],
}));
jest.mock('../services/canonicalGeographyService', () => ({
  canonicalGeographyService: {
    getConstituencies: async () => [
      { name: 'Seat One', acNo: 1, currentMLA: 'Present Member' },
      { name: 'Seat Two', acNo: 2, currentMLA: 'Other' },
    ],
  },
}));
jest.mock('../services/assemblyArchive', () => ({
  loadServerPodium: () => ({
    1: [
      {
        year: 2023,
        winner: { name: 'Past Member' },
        resultSourceUrl: 'https://results.eci.gov.in/test',
      },
    ],
  }),
}));
const directory =
  '<table><tr><th>Name of the Minister</th><th>Portfolio</th><th>Constituency</th></tr>' +
  ['Chief Minister and all other unallocated portfolios', 'Finance', 'Law', 'Transport', 'Health']
    .map((job, i) => '<tr><td></td><td>Person ' + i + '</td><td>' + job + '</td><td>Seat</td></tr>')
    .join('') +
  '</table>';
test('refuses truncated or ambiguous lists', () => {
  expect(readCabinet(directory.slice(0, 120))).toEqual([]);
  expect(readCabinet(directory + directory)).toEqual([]);
});
test('uses official names and limits unallocated claims', () => {
  const rows = readCabinet(directory);
  expect(officeAnswer(rows, 'who is the current cm of telangana')).toContain('Person 0');
  expect(officeAnswer(rows, 'తెలంగాణ ముఖ్యమంత్రి ఎవరు')).toContain('Person 0');
  expect(officeAnswer(rows, 'who holds the education portfolio ministry in telangana')).toContain(
    'not named explicitly',
  );
  expect(
    officeAnswer(readCabinet(directory.replace('Health', 'Education')), 'who holds education'),
  ).toBe('Person 4 — Education');
  expect(officeAnswer(rows, 'who was cm in 2019')).toBeUndefined();
  expect(officeAnswer(rows, 'who is deputy chief minister')).toBeUndefined();
});
test('named seat beats selected seat and historical results never supply the incumbent', async () => {
  expect((await civicContext('Who is the MLA of Seat One?', 'TS', 2))?.answer).toContain(
    'Present Member',
  );
  expect((await civicContext('Who won Seat One in 2023?', 'TS', 2))?.answer).toContain(
    'Past Member',
  );
  expect(
    (await civicContext('Who is the MLA of Seat One and Seat Two?', 'TS', 2))?.answer,
  ).toBeUndefined();
  expect((await civicContext('Who is the CM of Karnataka?', 'TS', 2))?.answer).toBeUndefined();
});

test('does not substitute a selected Assembly seat for a different request', async () => {
  expect(
    (await civicContext('Who represents Seat One in Parliament?', 'TS', 1))?.text,
  ).not.toContain('Present Member');
  expect((await civicContext('Who is the MLA of Nonexistent?', 'TS', 1))?.text).not.toContain(
    'Present Member',
  );
});
test('does not invent a minister when the two government sources disagree', async () => {
  const old = global.fetch;
  try {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(new Response(directory, { headers: { 'content-type': 'text/html' } }))
      .mockResolvedValueOnce(
        new Response('Different person', { headers: { 'content-type': 'text/html' } }),
      );
    const result = await civicContext('Who is the current CM of Telangana?', 'TS');
    expect(result?.answer).toContain('could not check');
    expect(result?.evidence).toBeUndefined();
  } finally {
    global.fetch = old;
  }
});

test('India chat supports general political explanations, Parliament, and switches of state', async () => {
  const national = await civicContext('What is federalism?', 'IN');
  expect(indiaPrompt(national!)).toContain('background knowledge');
  expect(indiaPrompt(national!)).toContain(
    'Credit archive totals to the Poligram Assembly archive',
  );
  expect((await civicContext('How does the Lok Sabha work?', 'TS', 1))?.text).toContain(
    'Parliament snapshot',
  );
  expect((await civicContext('Who is the CM of Karnataka?', 'TS'))?.text).toContain(
    'Chief Minister of Karnataka',
  );
  expect((await civicContext('కర్ణాటక ముఖ్యమంత్రి ఎవరు?', 'TS'))?.text).toContain(
    'Chief Minister of Karnataka',
  );
  expect((await civicContext('Who is the MLA of Seat One?', 'IN'))?.answer).toContain('(KA)');
  expect((await civicContext('Who is the prime minister of India?', 'TS'))?.text).toContain(
    'Prime Minister of India',
  );
  expect((await civicContext('Who is the CM of Ladakh?', 'TS'))?.text).not.toContain('Telangana');
  expect((await civicContext('Compare Karnataka and Telangana', 'IN'))?.text).toContain(
    'Karnataka',
  );
});
