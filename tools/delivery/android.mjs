import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID, createHash } from 'node:crypto';
const exec = promisify(execFile);
const config = JSON.parse(fs.readFileSync('delivery.json'));
const { packageId, minimum, probes } = config.android;
assert(
  /^[a-zA-Z][a-zA-Z0-9_.]+$/.test(packageId) &&
    Number.isInteger(minimum) &&
    minimum > 0 &&
    probes.length,
);
const adb =
  process.env.ADB ||
  (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe')
    : 'adb');
const run = async (...args) =>
  (await exec(adb, args, { timeout: 30000, maxBuffer: 10000000, windowsHide: true })).stdout;
const devices = (await run('devices'))
  .split(/\r?\n/)
  .filter((l) => /\sdevice$/.test(l))
  .map((l) => l.split(/\s/)[0]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const output = '.delivery';
if (!fs.existsSync(output)) fs.mkdirSync(output);
assert(fs.realpathSync(output).startsWith(fs.realpathSync('.') + path.sep));
const results = await Promise.all(
  devices.map(async (serial, i) => {
    const shell = (command) => run('-s', serial, 'shell', command);
    const result = { device: i + 1, checks: [] };
    try {
      result.model = (await shell('getprop ro.product.model')).trim();
      const info = await shell('dumpsys package ' + packageId);
      result.version = info.match(/versionName=([^\s]+)/)?.[1];
      assert(result.version);
      const apk = (await shell('pm path ' + packageId))
        .split(/\r?\n/)
        .find((l) => l.endsWith('/base.apk'))
        ?.slice(8);
      assert(apk && /^\/[a-zA-Z0-9._~+/=-]+$/.test(apk));
      result.apk = (await shell('sha256sum ' + apk)).split(/\s/)[0];
      assert(/^[a-f0-9]{64}$/.test(result.apk));
      for (const probe of probes) {
        assert(config.journeys.some((j) => j.id === probe.journey));
        assert(/^[a-zA-Z][\w+.-]*:\/\/[\w/?&=.%_-]+$/.test(probe.url));
        const expected = probe.expect.map((v) =>
          typeof v === 'string'
            ? v
            : v.fields.reduce((x, k) => x[k], JSON.parse(fs.readFileSync(v.source))),
        );
        assert(expected.length && expected.every((x) => typeof x === 'string' && x.length));
        const file = '/data/local/tmp/' + randomUUID() + '.xml';
        await shell(
          "am start -W -a android.intent.action.VIEW -d '" + probe.url + "' " + packageId,
        );
        let passed = false;
        try {
          for (let attempt = 0; attempt < 5 && !passed; attempt++) {
            await sleep(1400);
            const xml = await shell('uiautomator dump ' + file + ' >/dev/null && cat ' + file);
            const labels = Array.from(xml.matchAll(/<node [^>]+>/g), (m) => m[0])
              .filter((x) => x.includes('package="' + packageId + '"'))
              .join('\n');
            passed = expected.every((v) => labels.includes(v));
          }
        } finally {
          await shell('rm -f ' + file);
        }
        result.checks.push({ journey: probe.journey, url: probe.url, passed });
      }
    } catch (error) {
      result.error = error.code || 'Device or assertion failed';
    }
    return result;
  }),
);
const passed =
  results.length >= minimum &&
  new Set(results.map((r) => r.apk)).size === 1 &&
  results.every(
    (r) => !r.error && r.checks.length === probes.length && r.checks.every((t) => t.passed),
  );
const report = {
  time: new Date().toISOString(),
  minimum,
  packageId,
  passed,
  results,
  revision: (await exec('git', ['rev-parse', 'HEAD'])).stdout.trim(),
  plan: createHash('sha256').update(JSON.stringify(config.android)).digest('hex'),
};
const out = path.join(output, 'android-' + randomUUID() + '.json');
fs.writeFileSync(out, JSON.stringify(report, null, 2), { flag: 'wx' });
console.log(out, JSON.stringify(report));
if (!passed) process.exitCode = 1;
