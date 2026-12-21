import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { inventory } from './actions.mjs';
import { authenticate } from './approval.mjs';

const self = fileURLToPath(import.meta.url);
const root = process.cwd();
const read = (p) => fs.readFileSync(p, 'utf8');
const json = (p) => JSON.parse(read(p));
const hash = (b) => createHash('sha256').update(b).digest('hex');
const nonempty = (s) => typeof s === 'string' && s.trim().length > 0;
const git = (...args) => {
  const r = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 32e6 });
  return r.status === 0 ? r.stdout.trimEnd() : undefined;
};
const required = [
  'instructions',
  'state',
  'acceptance',
  'defects',
  'decisions',
  'releases',
  'operations',
  'architecture',
  'privacy',
  'pipeline',
];
const gates = [
  'independent-review',
  'full-ci',
  'data-integrity',
  'privacy-security',
  'recovery',
  'performance',
  'accessibility-localization',
  'staging-parity',
  'founder-acceptance',
];
function local(p, folder = false) {
  assert(
    nonempty(p) && !path.isAbsolute(p) && !p.split(/[\\/]/).includes('..'),
    'Invalid relative path ' + p,
  );
  const real = fs.realpathSync(p);
  assert(real.startsWith(fs.realpathSync(root) + path.sep), 'Outside project ' + p);
  assert(folder ? fs.statSync(p).isDirectory() : fs.statSync(p).isFile(), 'Wrong path type ' + p);
  return p;
}
function unique(items, label) {
  assert(
    Array.isArray(items) && items.every(nonempty) && new Set(items).size === items.length,
    'Missing or duplicate ' + label,
  );
}
export function validate(c) {
  assert(nonempty(c.project) && nonempty(c.goal), 'Project and goal required');
  for (const key of required) local(c.records[key]);
  for (const p of Object.values(c.records)) local(p);
  assert(Object.keys(c.sources).length, 'Document authoritative sources');
  for (const p of Object.values(c.sources)) local(p, fs.statSync(p).isDirectory());
  unique(c.jest, 'test workspace');
  for (const p of c.jest) local(p, true);
  assert(c.journeys.length, 'Define a user journey');
  unique(
    c.journeys.map((j) => j.id),
    'requirement ID',
  );
  const screens = c.journeys.flatMap((j) => {
    assert(Array.isArray(j.screens), 'List the screens for ' + j.id);
    return j.screens;
  });
  unique(screens, 'screen owner');
  for (const j of c.journeys) {
    assert(
      /^[A-Z][A-Z0-9-]*$/.test(j.id) &&
        [j.title, j.owner, j.accept].every(nonempty) &&
        j.accept.length >= 25,
      'Incomplete requirement ' + j.id,
    );
    local(j.entry);
    unique(j.tests, 'test in ' + j.id);
    for (const p of j.screens) local(p);
  }
  unique(c.checks, 'shared test');
  for (const p of new Set([...c.checks, ...c.journeys.flatMap((j) => j.tests)])) {
    local(p);
    assert(
      /^[\w./@-]+\.test\.[cm]?[jt]sx?$/.test(p) && !p.startsWith('-'),
      'Expected a test file ' + p,
    );
    if (!workspace(c, p)) assert(/\.[cm]?js$/.test(p), 'Missing Jest workspace ' + p);
  }
  if (c.inventory) {
    const base = local(c.inventory, true);
    const routes = fs
      .readdirSync(base, { recursive: true })
      .map((x) => x.replaceAll('\\', '/'))
      .filter((x) => /\.tsx$/.test(x) && !/(^|\/)_layout\.tsx$/.test(x))
      .map((x) => base + '/' + x);
    const diff = [
      ...routes.filter((x) => !screens.includes(x)),
      ...screens.filter((x) => !routes.includes(x)),
    ];
    assert(!diff.length, 'Review route ownership ' + diff.join(', '));
  }
  return screens.length;
}
function workspace(c, p) {
  return c.jest.find((w) => p.startsWith(w + '/'));
}
function run(c) {
  const results = {},
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'delivery-'));
  const tests = [...new Set([...c.checks, ...c.journeys.flatMap((j) => j.tests)])];
  function node(args, cwd = root) {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, args, {
      cwd,
      env,
      encoding: 'utf8',
      timeout: 300000,
      maxBuffer: 16e6,
    });
    if (r.status !== 0)
      console.error(r.error?.message || r.stderr.slice(-1200) || r.stdout.slice(-1200));
    return r;
  }
  try {
    for (const t of tests.filter((t) => !workspace(c, t))) {
      const r = node(['--test', '--test-reporter=tap', t]);
      results[t] =
        r.status === 0 &&
        /^# pass [1-9]/m.test(r.stdout) &&
        !/^# (skipped|todo|cancelled) [1-9]/m.test(r.stdout) &&
        r.stdout
          .split(/\r?\n/)
          .some((l) => l.startsWith('# Subtest: ') && !l.endsWith(path.basename(t)));
    }
    for (const w of c.jest) {
      const group = tests.filter((t) => workspace(c, t) === w);
      if (!group.length) continue;
      const out = path.join(tmp, 'results.json');
      fs.rmSync(out, { force: true });
      const r = node(
        [
          path.resolve('node_modules/jest/bin/jest.js'),
          '--runInBand',
          '--forceExit',
          '--ci',
          '--json',
          '--outputFile',
          out,
          '--runTestsByPath',
          ...group.map((p) => path.resolve(p)),
        ],
        w,
      );
      const data = fs.existsSync(out) ? json(out) : null;
      for (const p of group) {
        const suite = data?.testResults.find((t) => path.relative(t.name, path.resolve(p)) === '');
        results[p] = !!(
          suite?.status === 'passed' &&
          suite.assertionResults.length &&
          suite.assertionResults.every((t) => t.status === 'passed')
        );
      }
      if (r.status !== 0 || !data?.success) results[w + ' runner'] = false;
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return results;
}
function records(p) {
  const lines = read(p).split(/\r?\n/),
    out = [];
  let header;
  for (const l of lines) {
    if (!l.startsWith('|')) {
      header = null;
      continue;
    }
    const cells = l
      .slice(1)
      .replace(/\|\s*$/, '')
      .split(/(?<!\\)\|/)
      .map((s) => s.replace(/[*`]/g, '').trim());
    if (!header) {
      header = cells;
      continue;
    }
    if (!cells[0] || /^:?-+/.test(cells[0])) continue;
    const col = header.findIndex((x) => /status/i.test(x));
    if (col > 0) out.push([cells[0], cells[1], cells[col]]);
  }
  return out;
}
const escape = (v) =>
  String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const remote = process.env.GITHUB_ACTIONS === 'true';
const link = (p, title = p) =>
  '<a href="' +
  escape(
    remote
      ? 'https://github.com/' +
          process.env.GITHUB_REPOSITORY +
          '/blob/' +
          process.env.GITHUB_SHA +
          '/' +
          p.split('/').map(encodeURIComponent).join('/')
      : pathToFileURL(path.resolve(p)).href,
  ) +
  '">' +
  escape(title) +
  '</a>';
function render(c, s) {
  const e = escape,
    badge = (t) => '<span class="' + (t === 'Passed' ? 'ok' : 'warn') + '">' + e(t) + '</span>';
  const cards = c.journeys
    .map(
      (j) =>
        '<details class="journey" data-state="' +
        e(s.status[j.id]) +
        '"><summary>' +
        badge(s.status[j.id]) +
        '<b>' +
        e(j.title) +
        '</b> · ' +
        e(j.id) +
        '</summary><p>' +
        e(j.accept) +
        '<details><summary>Control review · ' +
        s.controls.filter((x) => x.journeys.includes(j.id)).length +
        ' event bindings</summary>' +
        s.controls
          .filter((x) => x.journeys.includes(j.id))
          .map(
            (x) =>
              '<p>' +
              link(x.p, x.p.split('/').pop() + ' · line ' + x.line) +
              ' ' +
              e(x.tag + ' ' + x.event) +
              '<br>' +
              e(x.scenario) +
              '</p>',
          )
          .join('') +
        '</details>' +
        '</p><p>Responsible team · ' +
        e(j.owner) +
        '</p><small>' +
        [j.entry, ...j.screens, ...j.tests]
          .map(
            (p) =>
              link(p) +
              (p in s.results ? ' ' + badge(s.results[p] ? 'Passed' : 'Check failed') : ''),
          )
          .join('<br>') +
        '</small></details>',
    )
    .join('');
  const rows = Object.entries(c.records)
    .map(([k, p]) => {
      const items =
        !remote && ['defects', 'releases', 'acceptance', 'state'].includes(k) ? records(p) : [];
      return (
        '<details><summary>' +
        e(k) +
        ' · ' +
        link(p, 'Open original') +
        '</summary>' +
        items.map((r) => '<p>' + r.map(e).join(' · ') + '</p>').join('') +
        '</details>'
      );
    })
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(c.project)} · Delivery review</title>
<style>body{font:16px/1.55 system-ui;color:#162e42;background:#f3f6f8;max-width:1000px;margin:auto;padding:3vw}header,details,.panel{background:white;padding:16px 22px;margin:8px 0;border-radius:14px}header{background:#102c43;color:white;padding:28px}h1{line-height:1.15;margin:8px 0}h2{margin:26px 0 8px}small{overflow-wrap:anywhere}a{color:#006d79}summary{cursor:pointer;overflow-wrap:anywhere}span{display:inline-block;font-size:14px;font-weight:600;padding:3px 10px;border-radius:8px;margin-right:10px}.ok{background:#def6ed;color:#075f4c}.warn{background:#fff0cb;color:#74460b}input,select,button{font:inherit;padding:9px;max-width:100%;margin:4px;border:1px solid #97abb9;border-radius:8px;background:white}button{cursor:pointer}@media print{input,select,button{display:none}details{break-inside:avoid}}</style>
<header>DELIVERY REVIEW · ${e(s.revision.slice(0, 12))} · ${s.clean ? 'Clean checkout' : 'Local changes or unversioned'}<h1>${e(c.project)}</h1>${e(c.goal)}<p>${e(s.time)} · Snapshot</p></header>
<h2>What was checked</h2><div class="panel"><b>${s.screens} screen files · ${c.journeys.length} journeys · ${Object.values(s.results).filter(Boolean).length} passing test files</b><p>${e(s.message)}</p>Passing tests cover selected behaviours. They do not certify a complete journey, data accuracy or production readiness.</div>
<h2>Release review</h2><div class="panel">${
    s.gaps.length
      ? '<strong>Evidence incomplete</strong><p>' +
        s.gaps
          .filter((g) => !g.startsWith('Evidence needed for '))
          .map(e)
          .join(' · ') +
        '</p><details><summary>Review all ' +
        s.gaps.length +
        ' outstanding checks</summary><ul>' +
        s.gaps.map((g) => '<li>' + e(g) + '</li>').join('') +
        '</ul></details>'
      : 'Evidence references checked. Independent review of their contents is required.'
  }</div>
<h2>Journeys</h2><input id="query" aria-label="Search journeys" placeholder="Search features or files"><select id="filter" aria-label="Test result"><option value="">All results</option>${[...new Set(Object.values(s.status))].map((t) => '<option>' + e(t) + '</option>').join('')}</select><button id="expand">Expand visible</button><p id="count" aria-live="polite"></p>${cards}
<h2>Shared checks</h2>${c.checks.map((p) => '<p>' + link(p) + ' ' + badge(p in s.results ? (s.results[p] ? 'Passed' : 'Failed') : 'Not run') + '</p>').join('')}
<h2>Authoritative sources and entry points</h2><div class="panel">${Object.entries(c.sources)
    .map(([k, v]) => link(v, k))
    .join(' · ')}</div>
<h2>Existing records</h2>Historical table extracts. Open the originals for context and current authority. ${rows}
<script>const by=id=>document.getElementById(id),items=[...document.querySelectorAll('.journey')];function refresh(){let n=0;for(const el of items){el.hidden=!(el.textContent.toLowerCase().includes(by('query').value.toLowerCase())&&(!by('filter').value||by('filter').value===el.dataset.state));if(!el.hidden)n++}by('count').textContent=n+' journeys shown'}by('query').oninput=by('filter').onchange=refresh;by('expand').onclick=()=>items.filter(x=>!x.hidden).forEach(x=>x.open=true);refresh()</script></html>`;
}
export function gapsFor(c, s, proof) {
  const gaps = [];
  if (c.android) {
    try {
      const { file, sha256, apk } = proof.android;
      const bytes = fs.readFileSync(local(file));
      assert(hash(bytes) === sha256 && /^[a-f0-9]{64}$/.test(apk));
      const report = JSON.parse(bytes);
      const { results } = report;
      assert(
        report.passed === true &&
          report.revision === s.revision &&
          report.plan === hash(JSON.stringify(c.android)),
      );
      assert(
        report.packageId === c.android.packageId &&
          c.android.minimum >= 1 &&
          results.length >= c.android.minimum,
      );
      assert(
        new Set(results.map((r) => r.device)).size === results.length && c.android.probes.length,
      );
      for (const r of results) {
        assert(!r.error && r.apk === apk && r.checks.length === c.android.probes.length);
        c.android.probes.forEach(({ url, journey }, i) => {
          const check = r.checks[i];
          assert(check.passed === true && check.journey === journey && check.url === url);
        });
      }
    } catch {
      gaps.push('Android checks need matching device, build and revision evidence');
    }
  }
  if (!s.clean) gaps.push('A clean Git revision is required');
  if (!Object.keys(s.results).length || !Object.values(s.results).every(Boolean))
    gaps.push('Automated checks missing or unsuccessful');
  if (proof && (proof.revision !== s.revision || !s.clean))
    gaps.push('Evidence does not match this checkout');
  for (const j of c.journeys) if (!j.tests.length) gaps.push('Missing test mapping for ' + j.id);
  for (const id of [...gates, ...c.journeys.map((j) => j.id)]) {
    const entry = proof?.items?.[id];
    if (!entry) {
      gaps.push('Evidence needed for ' + id);
      continue;
    }
    try {
      const p = local(entry.file);
      assert(
        nonempty(entry.reviewer) &&
          entry.result === 'pass' &&
          entry.sha256 === hash(fs.readFileSync(p)) &&
          fs.statSync(p).size > 0,
      );
      assert(entry.environment === 'staging' || entry.environment === 'release');
      assert(entry.revision === s.revision && /^[a-f0-9]{40}$/.test(s.revision));
      if (id === 'independent-review')
        assert(
          nonempty(proof.author) &&
            proof.author.trim().toLowerCase() !== entry.reviewer.trim().toLowerCase(),
        );
    } catch {
      gaps.push('Review evidence for ' + id);
    }
  }
  return gaps;
}
function init(name) {
  assert(nonempty(name), 'Supply a project name');
  assert(!fs.existsSync('delivery.json'), 'Existing configuration preserved');
  const setup = {
    project: name,
    authorities: '',
    goal: '',
    records: Object.fromEntries(required.map((k) => [k, ''])),
    sources: {},
    jest: [],
    checks: [],
    journeys: [],
  };
  fs.writeFileSync('delivery.json', JSON.stringify(setup, null, 2) + '\n', { flag: 'wx' });
  console.log(
    'Created delivery.json. Connect your existing records and define the first journey using README.md.',
  );
}
function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'init') return init(arg);
  assert(
    ['validate', 'report', 'verify', 'release', 'impact'].includes(cmd),
    'Use init, validate, report, verify, impact or release',
  );
  const c = json('delivery.json'),
    screens = validate(c);
  const controls = inventory(c);
  console.log(c.project, screens, 'screens', c.journeys.length, 'journeys');
  if (cmd === 'validate') return;
  if (cmd === 'impact') {
    const base = arg || 'HEAD';
    assert(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(base), 'Use a revision or branch name');
    const delta = git('diff', '--name-only', '-z', base, '--');
    const added = git('ls-files', '-z', '--others', '--exclude-standard');
    assert(delta !== undefined && added !== undefined, 'Cannot compare this Git revision');
    for (const p of (delta + '\0' + added).split('\0').filter(Boolean)) {
      const ids = c.journeys
        .filter((j) => [...j.screens, ...j.tests, j.entry].includes(p))
        .map((j) => j.id);
      const sources = Object.entries(c.sources)
        .filter(([, v]) => p === v || p.startsWith(v + '/'))
        .map(([k]) => k);
      console.log(
        p,
        '→',
        [...ids, ...sources].join(', ') || 'Shared or unmapped. Review dependencies.',
      );
    }
    return;
  }
  const output = '.delivery';
  if (!fs.existsSync(output)) fs.mkdirSync(output);
  local(output, true);
  const revision = git('rev-parse', 'HEAD') || 'unversioned';
  const upstream = git('rev-parse', '--abbrev-ref', '@{upstream}');
  const initiallyClean = git('status', '--porcelain') === '';
  const results = cmd === 'report' ? {} : run(c);
  const clean =
    initiallyClean &&
    /^[0-9a-f]{40}$/.test(revision) &&
    git('status', '--porcelain') === '' &&
    git('rev-parse', 'HEAD') === revision;
  const status = Object.fromEntries(
    c.journeys.map((j) => [
      j.id,
      !j.tests.length
        ? 'No test mapped'
        : cmd === 'report'
          ? 'Not run'
          : j.tests.every((t) => results[t])
            ? 'Passed'
            : 'Investigate',
    ]),
  );
  const s = { revision, clean, screens, controls, time: new Date().toISOString(), results, status };
  const bytes = cmd === 'release' ? fs.readFileSync(local(arg)) : null;
  const proof = bytes ? JSON.parse(bytes) : null;
  s.gaps = gapsFor(c, s, proof);
  try {
    assert(bytes);
    authenticate(c, bytes, json(local(arg + '.signatures.json')));
  } catch {
    s.gaps.unshift('Founder and independent review signatures required');
  }
  const missing = controls.filter(
    (x) =>
      !Array.isArray(proof?.controls?.[x.key]) ||
      !x.journeys.every((id) => proof.controls[x.key].includes(id)),
  );
  if (missing.length)
    s.gaps.push(missing.length + ' control bindings need review in their linked journeys');
  if (upstream && git('rev-parse', '@{upstream}') !== revision) {
    s.gaps.unshift(
      'Local revision differs from the tracked branch ' +
        upstream +
        '. Verify publication before release.',
    );
  }
  s.message =
    cmd === 'report'
      ? 'Inventory only. No tests were run.'
      : Object.values(results).every(Boolean) && Object.keys(results).length
        ? 'Selected automated checks passed.'
        : 'Investigate missing or failed checks.';
  const template = {
    project: c.project,
    ...(c.android ? { android: { file: '', sha256: '', apk: '' } } : {}),
    controls: Object.fromEntries(controls.map((x) => [x.key, []])),
    revision,
    author: '',
    items: Object.fromEntries(
      [...gates, ...c.journeys.map((j) => j.id)].map((id) => [
        id,
        { revision, environment: '', reviewer: '', file: '', sha256: '', result: '' },
      ]),
    ),
  };
  const files = {
    'control-review.json': JSON.stringify(controls, null, 2),
    'evidence-template.json': JSON.stringify(template, null, 2),
    'snapshot.json': JSON.stringify(s, null, 2),
    'dashboard.html': render(c, s),
    'handover.md': [
      '# ' + c.project + ' handover',
      s.time,
      revision,
      clean ? 'Clean checkout' : 'Local changes or unversioned',
      s.message,
      '## Investigate',
      ...Object.keys(results).filter((p) => !results[p]),
      '## Next evidence',
      ...s.gaps.map((g) => '- ' + g),
      '## Operating records',
      ...Object.values(c.records),
    ].join('\n\n'),
  };
  for (const [file, body] of Object.entries(files)) {
    const p = path.join(output, file);
    if (fs.existsSync(p)) assert(!fs.lstatSync(p).isSymbolicLink() && fs.statSync(p).nlink === 1);
    fs.writeFileSync(p, body);
  }
  console.log(
    s.message,
    Object.keys(results).filter((p) => !results[p]),
    'See .delivery/dashboard.html',
  );
  if (cmd === 'release' && s.gaps.length) {
    console.error(s.gaps);
    process.exitCode = 1;
  }
  if (cmd !== 'report' && (!Object.keys(results).length || !Object.values(results).every(Boolean)))
    process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === self) main();
