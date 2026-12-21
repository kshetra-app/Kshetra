import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { gapsFor } from './review.mjs';

const cli = fileURLToPath(new URL('./review.mjs', import.meta.url));
test('a clean disposable repository can pass with a complete index and rejects changed evidence', (t) => {
  const { cwd, execute, write, c, save } = fixture(t);
  c.android = {
    packageId: 'org.example',
    minimum: 2,
    probes: [{ journey: c.journeys[0].id, url: 'example://test', expect: ['Title'] }],
  };
  c.authorities = 'keys.json';
  save();
  const keys = ['REVIEWER', 'FOUNDER'].map((role) => {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    write(role + '.pem', publicKey.export({ format: 'pem', type: 'spki' }));
    return {
      privateKey,
      record: {
        role,
        keyId: role,
        identity: role,
        algorithm: 'Ed25519',
        publicKeyFile: role + '.pem',
        status: 'ACTIVE',
        validFrom: '2020-01-01',
      },
    };
  });
  write('keys.json', JSON.stringify({ authorities: keys.map((k) => k.record) }));
  function git(...args) {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
  write('.gitignore', '/.delivery/\n');
  git('init', '-q');
  git('add', '.');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'Fixture',
  );
  assert.equal(execute('verify').status, 0);
  const index = JSON.parse(fs.readFileSync(path.join(cwd, '.delivery/evidence-template.json')));
  index.author = 'Builder';
  const apk = 'a'.repeat(64);
  const digest = (value) => createHash('sha256').update(value).digest('hex');
  const deviceReport = JSON.stringify({
    revision: index.revision,
    plan: digest(JSON.stringify(c.android)),
    passed: true,
    packageId: c.android.packageId,
    results: [1, 2].map((device) => ({
      device,
      apk,
      checks: c.android.probes.map((p) => ({ ...p, passed: true })),
    })),
  });
  write('.delivery/device.json', deviceReport);
  index.android = { file: '.delivery/device.json', sha256: digest(deviceReport), apk };
  for (const [id, item] of Object.entries(index.items)) {
    const file = '.delivery/' + id + '.txt';
    write(file, id);
    Object.assign(item, {
      file,
      reviewer: 'Tester',
      environment: 'staging',
      result: 'pass',
      sha256: createHash('sha256').update(id).digest('hex'),
    });
  }
  index.items['independent-review'].reviewer = 'REVIEWER';
  index.items['founder-acceptance'].reviewer = 'FOUNDER';
  const bytes = Buffer.from(JSON.stringify(index));
  write('.delivery/index.json', bytes);
  const signatures = Object.fromEntries(
    ['independent-review', 'founder-acceptance'].map((id, i) => [
      id,
      {
        keyId: keys[i].record.keyId,
        signature: sign(null, bytes, keys[i].privateKey).toString('base64'),
      },
    ]),
  );
  const check = () => execute('release', '.delivery/index.json');
  assert.notEqual(check().status, 0);
  write('.delivery/index.json.signatures.json', JSON.stringify(signatures));
  const r = check();
  assert.equal(r.status, 0, r.stderr);
  write('.delivery/index.json', JSON.stringify(index, null, 2));
  assert.notEqual(check().status, 0);
  write('.delivery/index.json', bytes);
  write('.delivery/ME.txt', 'altered');
  assert.notEqual(check().status, 0);
});
function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'review-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  function execute(...args) {
    return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
  }
  function write(p, v) {
    fs.writeFileSync(path.join(cwd, p), v);
  }
  assert.equal(execute('init', '<script>demo</script>').status, 0);
  const c = JSON.parse(fs.readFileSync(path.join(cwd, 'delivery.json')));
  c.goal = 'Exercise the reusable framework';
  for (const key in c.records) c.records[key] = 'records.md';
  write('records.md', 'Project records');
  c.sources = { account: 'records.md' };
  fs.mkdirSync(path.join(cwd, 'screens'));
  write('screens/profile.tsx', '');
  write('flow.test.mjs', "import test from 'node:test';test('example',()=>{});");
  c.inventory = 'screens';
  c.journeys.push({
    id: 'ME',
    title: 'Account',
    owner: 'Team',
    screens: ['screens/profile.tsx'],
    entry: 'records.md',
    tests: ['flow.test.mjs'],
    accept: 'A signed-out visitor cannot see private media.',
  });
  const save = () => write('delivery.json', JSON.stringify(c));
  save();
  return { cwd, c, save, execute, write };
}
test('a second project initializes once, reports safely and refuses unsupported release claims', (t) => {
  const { cwd, execute, write } = fixture(t);
  assert.notEqual(execute('init', 'overwrite').status, 0);
  assert.equal(execute('validate').status, 0);
  const verified = execute('verify');
  assert.equal(verified.status, 0, verified.stderr + verified.stdout);
  const html = fs.readFileSync(path.join(cwd, '.delivery/dashboard.html'), 'utf8');
  assert.ok(html.includes('&lt;script&gt;demo') && !html.includes('<script>demo'));
  write('proof.json', '{}');
  assert.notEqual(execute('release', 'proof.json').status, 0);
  assert.equal(execute('report').status, 0);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(cwd, '.delivery/snapshot.json'))).results,
    {},
  );
});
test('missing, skipped and failed tests do not pass', (t) => {
  const { execute, write } = fixture(t);
  for (const s of [
    "throw Error('failure')",
    "import test from 'node:test';test.skip('skip',()=>{})",
    '',
  ]) {
    write('flow.test.mjs', s);
    assert.notEqual(execute('verify').status, 0);
  }
});
test('unmapped screens, duplicates and paths outside the project fail validation', (t) => {
  const { c, execute, save, write } = fixture(t);
  const first = c.journeys[0];
  c.journeys.push({ ...first });
  save();
  assert.notEqual(execute('validate').status, 0);
  c.journeys[1].id = 'OTHER';
  save();
  assert.notEqual(execute('validate').status, 0);
  c.journeys.pop();
  first.entry = '../records.md';
  save();
  assert.notEqual(execute('validate').status, 0);
  first.entry = 'records.md';
  save();
  write('screens/new.tsx', '');
  assert.notEqual(execute('validate').status, 0);
});
test('stale proof, altered hashes and self review remain open', () => {
  const s = { revision: 'a'.repeat(40), clean: true, results: { sample: true } };
  const c = { journeys: [] };
  const file = path.relative(process.cwd(), cli);
  const item = {
    file,
    sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
    environment: 'release',
    result: 'pass',
    revision: s.revision,
    reviewer: 'Reviewer',
  };
  const proof = {
    revision: s.revision,
    author: 'Developer',
    items: { 'independent-review': item },
  };
  const missing = () => gapsFor(c, s, proof).some((x) => x.includes('independent-review'));
  assert.equal(missing(), false);
  proof.author = 'reviewer';
  assert.equal(missing(), true);
  proof.author = 'Developer';
  item.sha256 = 'bad';
  assert.equal(missing(), true);
  proof.revision = 'b'.repeat(40);
  assert.ok(gapsFor(c, s, proof).some((x) => x.includes('checkout')));
});
