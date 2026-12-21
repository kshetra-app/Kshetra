import {test} from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {initSchema,importHistoricalPodiumResults} from '../scripts/build-seed-db.mjs';

test('offline archive retains historical identities and same-year bypolls',()=>{
 const db=new Database(':memory:');
 try {
 initSchema(db);
 const {total}=importHistoricalPodiumResults(db);
 assert.equal(db.prepare('SELECT count(*) n FROM historical_results').get().n,total);
 assert(total>=23498);
 const missing=db.prepare("SELECT winner_votes, winner_vote_share, first_runner_up_votes, total_valid_votes FROM historical_results WHERE state_code='AR' AND ac_no=23 AND year=2014").get();
 assert.deepEqual(missing,{winner_votes:null,winner_vote_share:null,first_runner_up_votes:null,total_valid_votes:null});
 const contests=db.prepare('SELECT election_type FROM historical_results WHERE state_code=? AND ac_no=? AND year=? ORDER BY election_type').pluck();
 assert.deepEqual(contests.all('HR',21,2024),['BYPOLL','GENERAL']);
 assert(contests.all('AP','historical-3-2',2004).length || contests.all('AP','historical-3-2',1999).length);
 assert.match(db.prepare("SELECT result_source_url FROM historical_results WHERE state_code='TS' AND year=2025 AND election_type='BYPOLL'").pluck().get(),/^https:/);
 } finally {db.close();}
});
