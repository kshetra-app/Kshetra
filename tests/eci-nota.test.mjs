import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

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
