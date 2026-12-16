import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (name) => JSON.parse(fs.readFileSync('data/historical/' + name + '.json', 'utf8'));
const archive = read('podiums/ap-podium');
const flat = read('ap-podium-results');
const fields = ['winner', 'firstRunnerUp', 'secondRunnerUp'];
test('AP historical identities are unique and match the import records', () => {
  for (const year of [1999, 2004]) {
    const seen = new Set();
    for (const [key, list] of Object.entries(archive)) {
      for (const c of list.filter((x) => x.year === year)) {
        const no = c.historicalConstituencyNumber;
        assert.ok(no >= 1 && no <= 187 && !seen.has(no), key);
        seen.add(no);
        assert.ok(c.resultSourceUrl.includes('_' + year + '.pdf#page='));
        assert.equal(c.marginWinnerToRunnerUp1, c.winner.votes - c.firstRunnerUp.votes);
        if (c.secondRunnerUp)
          assert.equal(c.marginWinnerToRunnerUp2, c.winner.votes - c.secondRunnerUp.votes);
        if (key.startsWith('historical-')) {
          assert.equal(key, 'historical-3-' + no);
          continue;
        }
        const rows = flat.filter((x) => x.acNo === Number(key) && x.year === year);
        assert.equal(rows.length, 1);
        for (const field of [
          ...fields,
          'historicalConstituencyNumber',
          'totalValidVotes',
          'resultSourceUrl',
        ])
          assert.deepEqual(c[field], rows[0][field]);
      }
    }
    assert.equal(seen.size, 187);
  }
});
test('Uravakonda is historical AC 169, not Tirupathi', () => {
  for (const [year, votes, parties] of [
    [1999, [54063, 45562, 489], ['INC', 'TDP', 'ATDP']],
    [2004, [55756, 47501, 1696], ['TDP', 'CPI(ML)(L)', 'PPOI']],
  ]) {
    const c = archive[149].find((x) => x.year === year);
    assert.equal(c.historicalConstituencyNumber, 169);
    assert.deepEqual(
      fields.map((k) => c[k].votes),
      votes,
    );
    assert.deepEqual(
      fields.map((k) => c[k].party),
      parties,
    );
    assert.equal(archive[169].find((x) => x.year === year).historicalConstituencyNumber, 136);
    assert.equal(archive[167].find((x) => x.year === year).historicalConstituencyNumber, 149);
  }
  assert.equal(archive[149].find((x) => x.year === 2004).winner.name, 'Payyavula Keshav');
});
