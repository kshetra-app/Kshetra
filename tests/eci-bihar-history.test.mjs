import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const archive = JSON.parse(
  readFileSync(new URL('../data/historical/podiums/br-podium.json', import.meta.url), 'utf8'),
);

test('Bihar 2005 uses a distinct October identity for each of the 243 seats', () => {
  const numbers = new Set();
  for (const contests of Object.values(archive)) {
    for (const row of contests.filter((c) => c.year === 2005 && c.electionMonth === 10)) {
      assert.match(row.resultSourceUrl, /^https:\/\/www\.eci\.gov\.in\/.*#page=\d+$/);
      const no = row.historicalConstituencyNumber;
      assert.ok(Number.isInteger(no) && no >= 1 && no <= 243 && !numbers.has(no));
      numbers.add(no);
      const { winner, firstRunnerUp, secondRunnerUp } = row;
      assert.equal(winner.votes - firstRunnerUp.votes, row.marginWinnerToRunnerUp1);
      for (const candidate of [winner, firstRunnerUp, secondRunnerUp].filter(Boolean)) {
        assert.ok(Math.abs(candidate.voteShare - (100 * candidate.votes) / row.totalValidVotes) < 0.00501);
      }
    }
  }
  assert.equal(numbers.size, 243);
});

test('October Patna East retains the correct third place without inheriting another filing', () => {
  const seat = archive[190].find((c) => c.year === 2005 && c.electionMonth === 10);
  assert.equal(seat.totalValidVotes, 118219);
  assert.equal(seat.secondRunnerUp.name, 'RAMESH CANDRA KAPOOR');
  assert.equal(seat.secondRunnerUp.votes, 5677);
  assert.equal(seat.marginWinnerToRunnerUp2, 64471);
  assert.equal(seat.marginRunnerUp1ToRunnerUp2, 28501);
});
