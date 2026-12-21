import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../data/historical/podiums/', import.meta.url);
const jurisdictions = {
  ap:'andhrapradesh', ar:'arunachalpradesh', as:'assam', br:'bihar', cg:'chhattisgarh',
  ga:'goa', gj:'gujarat', hp:'himachalpradesh', hr:'haryana', jh:'jharkhand',
  jk:'jammukashmir', ka:'karnataka', kl:'kerala', mh:'maharashtra', ml:'meghalaya',
  mn:'manipur', mp:'madhyapradesh', mz:'mizoram', nl:'nagaland', od:'odisha',
  pb:'punjab', py:'puducherry', rj:'rajasthan', tn:'tamilnadu', tr:'tripura',
  ts:'telangana', uk:'uttarakhand', up:'uttarpradesh', wb:'westbengal', dl:'delhi', sk:'sikkim',
};
test('Assembly filing links are unique across seats, roles, states and years', () => {
  const used = new Map();
  for (const file of readdirSync(root).filter(name => /^[a-z]{2}-podium\.json$/.test(name))) {
    const state=file.slice(0,2);
    const data=JSON.parse(readFileSync(new URL(file,root),'utf8'));
    for (const [seat, contests] of Object.entries(data)) {
      for (const row of contests) {
        const people=[row.winner,row.firstRunnerUp,row.secondRunnerUp,...(row.jointThird??[])];
        for (const candidate of people) {
          if (!candidate?.affidavitUrl) continue;
          const url=new URL(candidate.affidavitUrl);
          const where=[state,seat,row.year,candidate.name].join('/');
          assert.match(url.hostname,/^(www\.)?myneta\.info$/,where);
          const id=url.searchParams.get('candidate_id');
          assert.match(id??'',/^\d+$/,where);
          const key=url.pathname.split('/')[1].toLowerCase();
          const identity=key+'/'+Number(id);
          assert(!used.has(identity),where+' shares a filing with '+used.get(identity));
          used.set(identity,where);
          if(state==='ts' && row.year===2009 && key==='ap09')continue;
          if(state==='ka' && row.year===2008 && key==='karnatka2008')continue;
          if(candidate.affidavitElectionYear) {
            assert.equal(candidate.affidavitElectionYear,row.year);
            assert.equal(row.electionType,'BYPOLL');
            assert.equal(key,'telangana2023');
            assert(['ts/71/2024/2297','ts/71/2024/2296','ts/71/2024/2295','ts/61/2025/2310'].includes([state,seat,row.year,id].join('/')));
          } else assert.equal(key,jurisdictions[state]+row.year,where);
        }
      }
    }
  }
  assert(used.size>4000);
});
test('Addanki and Amadalavalasa use separate filings and portraits',()=>{
  const data=JSON.parse(readFileSync(new URL('ap-podium.json',root),'utf8'));
  const winner=seat=>data[seat].find(c=>c.year===2024).winner;
  assert.match(winner(6).affidavitUrl,/candidate_id=86$/);
  assert.match(winner(105).affidavitUrl,/candidate_id=91$/);
  assert.equal(winner(105).photoSourceUrl,winner(105).affidavitUrl);
  assert.notEqual(winner(105).photoUrl,winner(6).photoUrl);
});
