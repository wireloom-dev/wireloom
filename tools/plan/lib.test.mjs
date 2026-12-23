// Unit tests for the plan tooling. Run with: node --test "tools/plan/*.test.mjs"
// (flow.test.mjs next to this file exercises the same tooling end to end against a real git repository.)
// The collision rule is the foundation of the multi-agent protocol, so it gets tested like product code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ancestorsOf,
  branchName,
  checkStories,
  depthOf,
  findCollisions,
  isGolden,
  isOwnDropFile,
  loadManifest,
  matchesPattern,
  parityWithin,
  parsePattern,
  patternsOverlap,
  storySentence,
  topoSort,
  workPackageOfStory,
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

// ---------------------------------------------------------------------------------------------
// Stories
// ---------------------------------------------------------------------------------------------
const PERSONAS = { 'end-user': 'an end user', maintainer: 'a maintainer' };
const KINDS = { parity: 'as upstream', system: 'a property of the design' };
const story = (id, extra = {}) => ({
  id,
  kind: 'parity',
  as: 'end-user',
  title: 'Drag a node',
  want: 'to drag a node',
  so: 'I can arrange the graph',
  acceptance: ['The node follows the pointer.'],
  parity: [],
  ...extra,
});
const epic = (slug, workPackageIds, stories, id = 'E01') => ({ id, slug, title: slug, goal: 'A goal.', workPackages: workPackageIds, stories });
const plan = (epics, workPackages) => checkStories({ epics, personas: PERSONAS, storyKinds: KINDS, workPackages });

test('workPackageOfStory reads the work package from the story id', () => {
  assert.equal(workPackageOfStory('US-111-02'), 'WP-111');
  assert.equal(workPackageOfStory('US-11-02'), null);
  assert.equal(workPackageOfStory('US-111-2'), null);
  assert.equal(workPackageOfStory(undefined), null);
});

test('parityWithin: a reference is within itself and within any of its parents', () => {
  assert.equal(parityWithin('nodes.spec.ts', 'nodes.spec.ts'), true);
  assert.equal(parityWithin('nodes.spec.ts › Nodes › dragging', 'nodes.spec.ts'), true);
  assert.equal(parityWithin('nodes.spec.ts › Nodes › dragging › a test', 'nodes.spec.ts › Nodes › dragging'), true);
  assert.equal(parityWithin('nodes.spec.ts', 'nodes.spec.ts › Nodes'), false, 'the parent is not within the child');
  assert.equal(parityWithin('nodes.spec.tsx', 'nodes.spec.ts'), false, 'a shared prefix is not containment');
});

test('storySentence builds the sentence from persona, want and so', () => {
  assert.equal(storySentence(story('US-010-01'), PERSONAS), 'As an end user, I want to drag a node, so that I can arrange the graph.');
});

test('checkStories accepts a complete plan', () => {
  const workPackages = [wp('WP-010', [], []), wp('WP-011', ['WP-010'], [])];
  const epics = [epic('dragging', ['WP-010', 'WP-011'], [story('US-010-01'), story('US-011-01', { kind: 'system', as: 'maintainer' })])];
  assert.deepEqual(plan(epics, workPackages), []);
});

test('checkStories: every work package needs an epic and a story; a story needs an existing work package of its epic', () => {
  const workPackages = [wp('WP-010', [], []), wp('WP-011', [], []), wp('WP-012', [], [])];
  const epics = [
    epic('one', ['WP-010'], [story('US-010-01'), story('US-011-01'), story('US-099-01')]),
    epic('two', ['WP-011', 'WP-010'], [], 'E02'),
  ];
  const problems = plan(epics, workPackages);
  const has = (pattern) => assert.ok(problems.some((problem) => pattern.test(problem)), `expected ${pattern} in:\n${problems.join('\n')}`);
  has(/^WP-010: listed by two epics, one and two\.$/);
  has(/^US-011-01 in one: WP-011 is not one of the work packages of this epic\.$/);
  has(/^US-099-01 in one: there is no WP-099\.$/);
  has(/^WP-012: belongs to no epic\.$/);
  has(/^WP-012: has no story/);
  assert.ok(!problems.some((problem) => /^WP-010: has no story/.test(problem)));
});

test('checkStories: ids are unique and well formed, fields are present and shaped', () => {
  const workPackages = [wp('WP-010', [], [])];
  const bad = [
    story('US-010-01'),
    story('US-010-01'),
    story('STORY-1'),
    story('US-010-02', { as: 'nobody' }),
    story('US-010-03', { kind: 'wish' }),
    story('US-010-04', { want: 'to drag a node.' }),
    story('US-010-05', { so: '' }),
    story('US-010-06', { acceptance: [] }),
    story('US-010-07', { acceptance: ['No full stop'] }),
    story('US-010-08', { parity: ['nodes.spec.ts', 42] }),
    story('US-010-09', { notes: '' }),
  ];
  const problems = plan([epic('one', ['WP-010'], bad)], workPackages);
  for (const pattern of [
    /US-010-01 in one: duplicate story id/,
    /STORY-1 in one: id must look like US-111-02/,
    /US-010-02 in one: "as" must be one of end-user, maintainer/,
    /US-010-03 in one: "kind" must be one of parity, system/,
    /US-010-04 in one: "want" is a phrase inside a sentence/,
    /US-010-05 in one: "so" is required/,
    /US-010-06 in one: "acceptance" needs at least one criterion/,
    /US-010-07 in one: an acceptance criterion is a full sentence/,
    /US-010-08 in one: "parity" must be an upstream test reference or a list of them/,
    /US-010-09 in one: "notes" must be text when present/,
  ]) {
    assert.ok(problems.some((problem) => pattern.test(problem)), `expected ${pattern} in:\n${problems.join('\n')}`);
  }
});

test('checkStories: upstream tests are claimed by the work package and named by one of its stories', () => {
  const claims = { ...wp('WP-010', [], []), parity: ['nodes.spec.ts › Nodes › dragging', 'pane.spec.ts'] };
  const named = [story('US-010-01', { parity: ['nodes.spec.ts › Nodes › dragging › dragging a node'] }), story('US-010-02', { parity: ['pane.spec.ts'] })];
  assert.deepEqual(plan([epic('one', ['WP-010'], named)], [claims]), []);

  const unclaimed = [story('US-010-01', { parity: ['edges.spec.ts'] })];
  const problems = plan([epic('one', ['WP-010'], unclaimed)], [claims]);
  assert.ok(problems.some((problem) => /^US-010-01: names the upstream test "edges\.spec\.ts", which WP-010 does not claim/.test(problem)));
  assert.ok(problems.some((problem) => /^WP-010: claims the upstream test "pane\.spec\.ts", but none of its stories names it/.test(problem)));

  const tooWide = [story('US-010-01', { parity: ['nodes.spec.ts'] }), story('US-010-02', { parity: ['pane.spec.ts'] })];
  assert.ok(
    plan([epic('one', ['WP-010'], tooWide)], [claims]).some((problem) => /^US-010-01: names the upstream test "nodes\.spec\.ts"/.test(problem)),
    'a story may not name more than its work package claims',
  );
});

test('the real manifest: every story is valid, every work package has one, every claimed upstream test is named', async () => {
  const { epics, personas, storyKinds, workPackages } = await loadManifest();
  assert.deepEqual(checkStories({ epics, personas, storyKinds, workPackages }), []);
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

test('only the generated API goldens are exempt from path ownership', () => {
  assert.equal(isGolden('api/core-minimap.api.md'), true);
  for (const file of ['api/notes.md', 'api/sub/core.api.md', 'packages/core/api/core.api.md']) {
    assert.equal(isGolden(file), false, file);
  }
});
