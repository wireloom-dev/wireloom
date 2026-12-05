// Unit tests for the plan tooling. Run with: node --test "tools/plan/*.test.mjs"
// (flow.test.mjs next to this file exercises the same tooling end to end against a real git repository.)
// The collision rule is the foundation of the multi-agent protocol, so it gets tested like product code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ancestorsOf,
  branchName,
  depthOf,
  findCollisions,
  isOwnDropFile,
  loadManifest,
  matchesPattern,
  parsePattern,
  patternsOverlap,
  topoSort,
} from './lib.mjs';

const wp = (id, deps, owns, slug = id.toLowerCase()) => ({ id, slug, deps, owns });

test('parsePattern accepts exact files and trailing /** only', () => {
  assert.deepEqual(parsePattern('a/b.ts'), { kind: 'file', base: 'a/b.ts' });
  assert.deepEqual(parsePattern('a/b/**'), { kind: 'dir', base: 'a/b' });
  assert.deepEqual(parsePattern('a\\b\\**'), { kind: 'dir', base: 'a/b' });
  assert.throws(() => parsePattern('a/*.ts'));
  assert.throws(() => parsePattern('a/**/b'));
  assert.throws(() => parsePattern('**'));
});

test('patternsOverlap', () => {
  assert.equal(patternsOverlap('a/b/**', 'a/b/c/**'), true, 'nested directories overlap');
  assert.equal(patternsOverlap('a/b/**', 'a/b/x.ts'), true, 'file inside directory');
  assert.equal(patternsOverlap('a/b/**', 'a/bc/**'), false, 'a shared name prefix is not containment');
  assert.equal(patternsOverlap('a/b.ts', 'a/b.ts'), true);
  assert.equal(patternsOverlap('a/b.ts', 'a/c.ts'), false);
  assert.equal(patternsOverlap('a/store/**', 'a/store-kernel/**'), false);
});

test('matchesPattern', () => {
  assert.equal(matchesPattern('a/b/**', 'a/b/c/d.ts'), true);
  assert.equal(matchesPattern('a/b/**', 'a/bc/d.ts'), false);
  assert.equal(matchesPattern('a/b.ts', 'a\\b.ts'), true, 'Windows separators are normalised');
});

test('topoSort reports cycles, depthOf measures the longest chain', () => {
  const acyclic = [wp('A', [], []), wp('B', ['A'], []), wp('C', ['A', 'B'], [])];
  assert.deepEqual(topoSort(acyclic).cyclic, []);
  assert.equal(depthOf(acyclic).get('C'), 2);
  const cyclic = [wp('A', ['C'], []), wp('B', ['A'], []), wp('C', ['B'], [])];
  assert.equal(topoSort(cyclic).cyclic.length, 3);
});

test('findCollisions: overlap is a collision unless one work package is an ancestor of the other', () => {
  const independent = [wp('A', [], ['x/**']), wp('B', [], ['x/y/**'])];
  assert.equal(findCollisions(independent).collisions.length, 1);

  const chained = [wp('A', [], ['x/**']), wp('B', ['A'], ['x/y/**'])];
  assert.deepEqual(findCollisions(chained), { collisions: [], allowed: 1 });

  const transitive = [wp('A', [], ['x/**']), wp('B', ['A'], ['z/**']), wp('C', ['B'], ['x/y/**'])];
  assert.equal(findCollisions(transitive).collisions.length, 0, 'transitive ancestors count');

  const siblings = [wp('A', [], ['root/**']), wp('B', ['A'], ['root/s/**']), wp('C', ['A'], ['root/s/t.ts'])];
  const { collisions } = findCollisions(siblings);
  assert.deepEqual(
    collisions.map(({ a, b }) => `${a}-${b}`),
    ['B-C'],
    'siblings that share a parent still collide with each other',
  );
});

test('isOwnDropFile only accepts files named after the work package', () => {
  const me = { id: 'WP-110' };
  assert.equal(isOwnDropFile('plan/reports/WP-110.md', me), true);
  assert.equal(isOwnDropFile('plan/icr/WP-110-keyed-signals.md', me), true);
  assert.equal(isOwnDropFile('e2e/parity/passing/WP-110.txt', me), true);
  assert.equal(isOwnDropFile('plan/reports/WP-111.md', me), false);
  assert.equal(isOwnDropFile('plan/reports/WP-1100.md', me), false, 'a longer id is someone else');
  assert.equal(isOwnDropFile('plan/reports/sub/WP-110.md', me), false);
  assert.equal(isOwnDropFile('plan/PROTOCOL.md', me), false);
});

test('the real manifest is collision-free, acyclic and every agent work package is claimable', async () => {
  const { workPackages } = await loadManifest();
  assert.deepEqual(findCollisions(workPackages).collisions, []);
  assert.deepEqual(topoSort(workPackages).cyclic, []);
  const byId = new Map(workPackages.map((item) => [item.id, item]));
  for (const item of workPackages) {
    assert.match(branchName(item), /^wp\/\d{3}-[a-z0-9-]+$/);
    if (item.id !== 'WP-000') assert.ok(ancestorsOf(item.id, byId).has('WP-000'), `${item.id} must descend from WP-000`);
  }
});
