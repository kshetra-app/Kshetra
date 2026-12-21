import { createPublicKey, verify } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

// Sign the exact UTF-8 index bytes. No private keys or caller-provided key overrides.
export function authenticate(config, bytes, signatures) {
  const proof = JSON.parse(bytes);
  assert(proof.project === config.project && proof.author?.trim(), 'Incorrect approval scope');
  const registry = fs.realpathSync(config.authorities);
  assert(registry.startsWith(fs.realpathSync('.') + path.sep));
  const keys = JSON.parse(fs.readFileSync(registry)).authorities;
  const used = new Set([proof.author.trim().toLowerCase()]),
    material = new Set();
  for (const [id, roles] of [
    ['independent-review', ['CTO', 'REVIEWER']],
    ['founder-acceptance', ['FOUNDER']],
  ]) {
    const sig = signatures[id];
    const matches = keys.filter((a) => a.keyId === sig?.keyId);
    assert(matches.length === 1, 'Unknown or ambiguous authority');
    const a = matches[0];
    assert(a.algorithm === 'Ed25519' && roles.includes(a.role) && a.status === 'ACTIVE');
    assert(
      Date.parse(a.validFrom) <= Date.now() &&
        (!a.validUntil || Date.parse(a.validUntil) > Date.now()),
    );
    const identity = a.identity.trim().toLowerCase();
    assert(identity && !used.has(identity) && proof.items[id].reviewer === a.identity);
    used.add(identity);
    const file = fs.realpathSync(path.resolve(path.dirname(registry), a.publicKeyFile));
    assert(file.startsWith(path.dirname(registry) + path.sep));
    const key = createPublicKey(fs.readFileSync(file));
    const fingerprint = key.export({ type: 'spki', format: 'der' }).toString('base64');
    assert(!material.has(fingerprint) && key.asymmetricKeyType === 'ed25519');
    material.add(fingerprint);
    assert(verify(null, bytes, key, Buffer.from(sig.signature, 'base64')), 'Invalid approval');
  }
  return true;
}
