import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

function archived(state, number, year) {
  const rows = JSON.parse(readFileSync(new URL(`../data/historical/podiums/${state}-podium.json`, import.meta.url),'utf8'))[number]
    .filter(row => row.year === year);
  assert.equal(rows.length, 1);
  return rows[0];
}

test('Tripura uses the historical constituency instead of reusing a modern seat number', () => {
  for (const year of [2003, 2008]) {
    const charilam = archived('tr', 19, year);
    const boxanagar = archived('tr', 20, year);
    assert.equal(charilam.historicalConstituencyNumber, 18);
    assert.equal(charilam.constituencyName, 'CHARILAM');
    assert.equal(boxanagar.historicalConstituencyNumber, 19);
    assert.equal(boxanagar.constituencyName, 'BOXANAGAR');
    assert.equal(archived('tr', 'historical-3-54', year).constituencyName, 'KURTI');
  }
  assert.equal(archived('tr', 20, 2008).winner.votes, 13791);
});

test('Arunachal 2024 keeps uncontested seats separate from two-candidate polls', () => {
  const mukto = archived('ar', 3, 2024);
  assert.equal(mukto.unopposed, true);
  assert.equal(mukto.winner.name, 'Pema Khandu');
  assert.equal(mukto.winner.votes, undefined);
  assert.equal(mukto.totalValidVotes, undefined);
  assert.match(mukto.resultSourceUrl, /8-Constituency-Data-Summery-Report.pdf#page=3$/);
  const lumla = archived('ar', 1, 2024);
  assert.equal(lumla.secondRunnerUp, null);
  assert.equal(lumla.notaVotes, 65);
  assert.equal(lumla.totalValidVotes, 5040 + 3509 + 65);
});

test('Sikkim BL category never shifts age into the party column', () => {
  const seat = archived('sk', 1, 2024);
  assert.equal(seat.winner.age, 59);
  assert.equal(seat.winner.party, 'SKM');
  assert.equal(seat.winner.votes, 8271);
  const two = archived('sk', 31, 2024);
  assert.equal(two.notaVotes, 89);
  assert.equal(two.secondRunnerUp, null);
});

test('Jind keeps the January by-election separate from the later 2019 general election', () => {
  const rows = JSON.parse(readFileSync(new URL('../data/historical/podiums/hr-podium.json', import.meta.url), 'utf8'))['36']
    .filter(row => row.year === 2019);
  assert.equal(rows.length, 2);
  const bye = rows.find(row => row.electionType === 'BYPOLL');
  assert.equal(bye.resultDate, '2019-01-31');
  assert.equal(bye.winner.votes, 50578);
  assert.equal(bye.marginWinnerToRunnerUp1, 12930);
  // The card says IND HAND. The candidate stood for Congress.
  // https://indianexpress.com/article/india/inld-leaders-son-wins-jind-for-bjp-5563926/
  assert.equal(bye.secondRunnerUp.party, 'INC');
  assert.equal(rows.find(row => row.electionType !== 'BYPOLL').winner.votes, 58370);
});

test('Sonari preserves its 2019 number and keeps NOTA outside the podium', () => {
  const row = archived('as', 93, 2019);
  assert.equal(row.historicalConstituencyNumber, 106);
  assert.equal(row.electionType, 'BYPOLL');
  assert.equal(row.resultDate, undefined);
  assert.equal(row.secondRunnerUp, null);
  assert.equal(row.totalValidVotes, 66698 + 51268 + 4241);
});

test('Uncontested by-elections do not invent vote counts or margins', () => {
  for (const [state, seat, year] of [['mn', 60, 2020], ['nl', 51, 2021], ['nl', 58, 2021]]) {
    const row = archived(state, seat, year);
    assert.equal(row.unopposed, true);
    assert.equal(row.electionType, 'BYPOLL');
    assert.equal(row.winner.votes, undefined);
    assert.equal(row.marginWinnerToRunnerUp1, undefined);
  }
});

test('Nerela 2008 includes postal ballots in the margins', () => {
  const row = archived('dl', 1, 2008);
  assert.equal(row.totalValidVotes, 109494);
  assert.equal(row.firstRunnerUp.votes, 33827 + 3);
  assert.equal(row.marginWinnerToRunnerUp1, 832);
});

test('Padampur 2024 uses the whole poll and retains third place', () => {
  const row = archived('od', 1, 2024);
  assert.equal(row.totalValidVotes, 211320);
  assert.equal(row.winner.voteShare, 43.53);
  assert.equal(row.secondRunnerUp.name, 'Tankadhar Sahu');
  assert.equal(row.secondRunnerUp.votes, 30453);
});

test('Dimapur-I has only two candidates and a separate NOTA total', () => {
  const row = archived('nl', 1, 2023);
  assert.equal(row.secondRunnerUp, null);
  assert.equal(row.notaVotes, 195);
  assert.equal(row.totalValidVotes, row.winner.votes + row.firstRunnerUp.votes + row.notaVotes);
});

test('Kalavad ranks the actual third candidate below the NOTA count', () => {
  const row = archived('gj', 76, 2017);
  assert.equal(row.secondRunnerUp.name, 'SONDARVA DAMJIBHAI NAJABHAI');
  assert.equal(row.secondRunnerUp.votes, 2185);
  assert.equal(row.notaVotes, 2736);
});

test('Chincholi and Dhari each have a single cited by-election', () => {
  for (const [row, date, margin] of [
    [archived('ka',42,2019), '2019-05-23', 8030],
    [archived('gj',94,2020), '2020-11-10', 17209],
  ]) {
    assert.equal(row.electionType, 'BYPOLL');
    assert.equal(row.resultDate, date);
    assert.equal(row.marginWinnerToRunnerUp1, margin);
    assert.equal(new URL(row.resultSourceUrl).hostname, 'www.eci.gov.in');
  }
});

test('NOTA is never counted as a candidate in any Assembly archive', () => {
  const root = new URL('../data/historical/podiums/', import.meta.url);
  const files = readdirSync(root).filter(file => /^[a-z]{2}-podium\.json$/.test(file));
  assert.equal(files.length, 31);
  for (const file of files) {
    const seats = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
    for (const [seat, contests] of Object.entries(seats)) {
      for (const row of contests) {
        const where = [file, seat, row.year].join('/');
        for (const person of [row.winner, row.firstRunnerUp, row.secondRunnerUp, ...(row.jointThird ?? [])]) {
          if (!person) continue;
          for (const value of [person.name, person.party]) {
            assert.doesNotMatch(String(value).replace(/[^a-z]/gi, ''), /^(nota|noneoftheabove)$/i, where);
          }
        }
        if (!row.secondRunnerUp && row.notaVotes > 0 && !row.jointThird?.length) {
          assert.equal(row.marginWinnerToRunnerUp2 ?? null, null, where);
          assert.equal(row.marginRunnerUp1ToRunnerUp2 ?? null, null, where);
        }
      }
    }
  }
});

test('Thalassery 2021 retains NOTA but ranks only candidates',()=>{
 const seats=JSON.parse(readFileSync(new URL('../data/historical/podiums/kl-podium.json',import.meta.url),'utf8'));
 const seat=seats['13'].find(r=>r.year===2021);
 assert.equal(seat.totalValidVotes,132989);
 assert.equal(seat.notaVotes,2313);
 assert.equal(seat.secondRunnerUp.name,'SHAMSEER IBRAHIM');
 assert.equal(seat.secondRunnerUp.votes,1963);
 assert.equal(seat.marginWinnerToRunnerUp2,81810-1963);
 assert.equal(seat.marginRunnerUp1ToRunnerUp2,45009-1963);
 assert.equal(seat.secondRunnerUp.voteShare,1.48);
 assert.equal(seat.secondRunnerUp.totalAssets,785246);
 assert.equal(seat.secondRunnerUp.totalLiabilities,0);
 assert.match(seat.secondRunnerUp.affidavitUrl,/Kerala2021\/candidate\.php\?candidate_id=967$/);
 assert.match(seat.resultSourceUrl,/ceo\.kerala\.gov\.in\/pdf\/GE-2021\/statistical_report\.pdf#page=165$/);
});

test('Shahada 2024 separates the spelled-out NOTA entry from third place',()=>{
 const seats=JSON.parse(readFileSync(new URL('../data/historical/podiums/mh-podium.json',import.meta.url),'utf8'));
 const seat=seats['2'].find(r=>r.year===2024);
 assert.ok(seat.notaVotes>seat.secondRunnerUp.votes);
 assert.equal(seat.secondRunnerUp.name,'GOPAL SURESH BHANDARI');
 assert.equal(seat.secondRunnerUp.votes,2396);
 assert.equal(seat.marginWinnerToRunnerUp2,seat.winner.votes-2396);
 assert.equal(seat.marginRunnerUp1ToRunnerUp2,seat.firstRunnerUp.votes-2396);
});
