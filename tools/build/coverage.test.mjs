import assert from 'node:assert/strict';
import { test } from 'node:test';
import coverage from 'istanbul-lib-coverage';
import { alignBranches, floorFor } from './coverage.mjs';

const at = (line, column) => ({ start: { line, column }, end: { line, column: column + 5 } });

/** A file with one branch of two paths per entry: `[line, column, hits of the first, of the second]`. */
function report(...branches) {
  const branchMap = {};
  const b = {};
  branches.forEach(([line, column, first, second], id) => {
    branchMap[id] = { type: 'if', line, loc: at(line, column), locations: [at(line, column), at(line, column + 6)] };
    b[id] = [first, second];
  });
  return { 'a.ts': { path: 'a.ts', statementMap: {}, s: {}, fnMap: {}, f: {}, branchMap, b } };
}

function merged(first, second) {
  const map = coverage.createCoverageMap(first);
  map.merge(alignBranches(map, second));
  const { covered, total } = map.fileCoverageFor('a.ts').toSummary().branches;
  return `${covered}/${total}`;
}

test('a branch that two builds place differently counts once', () => {
  assert.equal(merged(report([3, 10, 1, 1]), report([3, 11, 0, 0])), '2/2');
  assert.equal(merged(report([3, 10, 1, 0]), report([3, 11, 0, 1])), '2/2');
});

test('a path that no run took still counts as not covered', () => {
  assert.equal(merged(report([3, 10, 1, 0]), report([3, 11, 1, 0])), '1/2');
  assert.equal(merged(report([3, 10, 0, 0]), report([3, 11, 0, 0])), '0/2');
});

test('several branches on one line are paired in order', () => {
  assert.equal(merged(report([3, 10, 1, 1], [3, 30, 0, 0]), report([3, 11, 0, 0], [3, 31, 0, 1])), '3/4');
});

test('branches that cannot be paired count on their own', () => {
  assert.equal(merged(report([3, 10, 1, 1]), report([4, 10, 0, 0])), '2/4');
  assert.equal(merged(report([3, 10, 1, 1]), report([3, 11, 0, 0], [3, 31, 0, 0])), '2/6');
});

test('each entry point of an extension package has a floor of its own', () => {
  assert.deepEqual(floorFor('packages/plugins/history/lib/stack.ts'), {
    directory: 'packages/plugins/history',
    floor: 90,
  });
  assert.deepEqual(floorFor('packages/routing/src/router.ts'), { directory: 'packages/routing/src', floor: 90 });
  assert.equal(floorFor('packages/schematics/build.ts'), null);
});
