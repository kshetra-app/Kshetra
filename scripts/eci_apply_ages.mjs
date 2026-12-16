// Only use ECI ages after matching both representations and all three ranked results.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const dir = process.argv[2];
const data = 'data/historical';
const slots = ['winner', 'firstRunnerUp', 'secondRunnerUp'];
const normal = (s) => s?.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const pending = [];
for (const file of fs
  .readdirSync(data + '/podiums')
  .filter((f) => /^[a-z]{2}-podium\.json$/.test(f))) {
  const state = file.slice(0, 2).toUpperCase();
  const source = data + '/podiums/' + file;
  const seed = data + '/' + file.replace('.json', '-results.json');
  if (!fs.existsSync(seed)) continue;
  const archive = read(source),
    flat = read(seed);
  let changes = 0,
    contests = 0;
  const cache = new Map();
  for (const [seat, records] of Object.entries(archive)) {
    for (const c of records) {
      if (!/^\d+$/.test(seat) || c.year < 2009 || c.year > 2026 || c.electionType === 'BYPOLL')
        continue;
      const united = c.year <= 2014 && ['AP', 'TS'].includes(state);
      const base = path.join(dir, (united ? 'AP' : state) + '-' + c.year);
      if (!fs.existsSync(base + '.rows')) continue;
      if (!cache.has(base)) {
        const meta = read(base + '.json');
        if (
          createHash('sha256')
            .update(fs.readFileSync(base + '.pdf'))
            .digest('hex') !== meta.sha256
        )
          throw Error(base);
        cache.set(base, read(base + '.rows'));
      }
      const matches = cache
        .get(base)
        .filter(
          (r) =>
            r.no === Number(seat) + (united && state === 'AP' ? 119 : 0) &&
            normal(r.name) === normal(c.constituencyName),
        );
      if (matches.length !== 1) continue;
      const s = matches[0];
      const others = flat.filter(
        (x) => x.electionYear === c.year && Number(x.acNo) === Number(seat),
      );
      if (
        others.length !== 1 ||
        s.rows.length !== 3 ||
        s.total !== c.totalValidVotes ||
        s.total !== (others[0].validVotes ?? others[0].totalValidVotes)
      )
        continue;
      const pair = [c, others[0]];
      if (
        !slots.every((key, i) => {
          const r = s.rows[i];
          return (
            Number.isInteger(r.age) &&
            r.age >= 25 &&
            r.age <= 110 &&
            pair.every(
              (x) =>
                x[key] &&
                normal(x[key].name) === normal(r.name) &&
                x[key].votes === r.votes &&
                x[key].party === r.party,
            )
          );
        })
      )
        continue;
      let changed = false;
      for (const [i, key] of slots.entries()) {
        if (pair.every((x) => x[key].age === s.rows[i].age)) continue;
        for (const x of pair) x[key].age = s.rows[i].age;
        changes++;
        changed = true;
      }
      if (changed) contests++;
    }
  }
  if (!changes) continue;
  console.log(state, changes, contests);
  for (const [f, obj] of [
    [source, archive],
    [seed, flat],
  ]) {
    const raw = fs.readFileSync(f, 'utf8'),
      indent = raw.startsWith('[\n') || raw.startsWith('{\n') ? 2 : 0;
    const encode = (o) => JSON.stringify(o, null, indent) + (raw.endsWith('\n') ? '\n' : '');
    if (encode(JSON.parse(raw)) !== raw) throw Error('Unexpected format ' + f);
    pending.push([f, encode(obj)]);
  }
}
if (process.argv.includes('--apply')) for (const [f, s] of pending) fs.writeFileSync(f, s);
