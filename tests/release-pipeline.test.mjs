import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyReleaseSource } from '../scripts/ci/release-pipeline.mjs';

const temporaryRoot = path.resolve(os.tmpdir());
const repository = mkdtempSync(path.join(temporaryRoot, 'poligram-release-test-'));
const git = (...args) =>
  execFileSync('git', args, {
    cwd: repository,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

try {
  git('init', '-q');
  git(
    '-c',
    'user.name=Release test',
    '-c',
    'user.email=release@example.test',
    'commit',
    '--allow-empty',
    '-m',
    'candidate',
  );
  git(
    '-c',
    'user.name=Release test',
    '-c',
    'user.email=release@example.test',
    'tag',
    '-a',
    'v1.0.0',
    '-m',
    'candidate',
  );
  const candidate = git('rev-parse', 'HEAD');
  const tagObject = git('rev-parse', 'refs/tags/v1.0.0');
  const tree = git('rev-parse', 'HEAD^{tree}');

  assert.deepEqual(verifyReleaseSource('v1.0.0', candidate, repository), {
    tag: 'v1.0.0',
    commit: candidate,
    tree,
  });
  assert.equal(verifyReleaseSource('v1.0.0', tagObject, repository).commit, candidate);
  assert.throws(() => verifyReleaseSource('1.0.0', candidate, repository), /release tag/);
  assert.throws(() => verifyReleaseSource('v1.0.0', 'HEAD', repository), /complete Git commit SHA/);
  assert.throws(() => verifyReleaseSource('v9.9.9', candidate, repository));

  git(
    '-c',
    'user.name=Release test',
    '-c',
    'user.email=release@example.test',
    'commit',
    '--allow-empty',
    '-m',
    'different',
  );
  assert.throws(() => verifyReleaseSource('v1.0.0', candidate, repository), /checked-out commit/);
  assert.throws(
    () => verifyReleaseSource('v1.0.0', git('rev-parse', 'HEAD'), repository),
    /checked-out commit/,
  );
  console.log('Release source verified with an annotated tag and a mismatched checkout.');
} finally {
  if (
    path.dirname(repository) === temporaryRoot &&
    path.basename(repository).startsWith('poligram-release-test-')
  ) {
    rmSync(repository, { recursive: true, force: true });
  }
}
