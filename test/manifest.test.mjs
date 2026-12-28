import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url), 'utf8'));

test('the package and lockfile declare the same open-ended Harness compatibility', () => {
  const manifest = read('package.json');
  const lock = read('package-lock.json');
  assert.equal(manifest.engines.dsh, '>=0.2.0');
  assert.equal(lock.packages[''].engines.dsh, manifest.engines.dsh);
  assert.equal(lock.packages[''].version, manifest.version);
  assert.equal(lock.version, manifest.version);
});
