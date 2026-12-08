#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function verifyReleaseSource(tag, expectedCommit, cwd = process.cwd()) {
  if (typeof tag !== 'string' || !/^v\d+\.\d+\.\d+$/.test(tag)) {
    throw new Error('Expected a release tag in vX.Y.Z format.');
  }
  if (typeof expectedCommit !== 'string' || !/^[a-f0-9]{40}$/.test(expectedCommit)) {
    throw new Error('Expected the complete Git commit SHA.');
  }

  const git = (...args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  const commit = git('rev-parse', '--verify', `refs/tags/${tag}^{commit}`);
  const eventCommit = git('rev-parse', '--verify', `${expectedCommit}^{commit}`);
  if (commit !== eventCommit || git('rev-parse', 'HEAD') !== eventCommit) {
    throw new Error('The release tag, expected commit and checked-out commit must agree.');
  }
  return { tag, commit, tree: git('rev-parse', `${commit}^{tree}`) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const tag = process.argv[2];
    const commit = process.env.GITHUB_SHA ?? process.argv[3];
    console.log(JSON.stringify(verifyReleaseSource(tag, commit), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
