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
 assert.match(seat.resultSourceUrl,/ceo\.kerala\.gov\.in\/pdf\/GE-2021\/statistical_report\.pdf#page=165$/);
});
