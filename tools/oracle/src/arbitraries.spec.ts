import type { NodeBase } from '@xyflow/system';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as arbitraries from './arbitraries';

const seed = { seed: 1, numRuns: 200 };

/** Number of ancestors; throws on a missing parent or a cycle. */
function depth(node: NodeBase, all: NodeBase[]): number {
  let current = node;
  let steps = 0;
  while (current.parentId) {
    const parent = all.find((other) => other.id === current.parentId);
    if (!parent || steps > all.length) throw new Error(`broken hierarchy at ${current.id}`);
    current = parent;
    steps += 1;
  }
  return steps;
}

describe('arbitraries', () => {
  it('makes nodes with and without sizes', async () => {
    const measured = async (sizes: arbitraries.NodeSizes): Promise<boolean[]> =>
      (await fc.sample(arbitraries.nodes({ minLength: 1, sizes }), seed)).flatMap((list) =>
        list.map((n) => !!n.measured),
      );
    expect((await measured('always')).every(Boolean)).toBe(true);
    expect((await measured('never')).some(Boolean)).toBe(false);
    expect(new Set(await measured('mixed')).size).toBe(2);
  });

  it('makes hierarchies of any depth and order', async () => {
    const lists = await fc.sample(arbitraries.hierarchy({ maxLength: 12 }), seed);
    const depths = lists.flatMap((list) => list.map((node) => depth(node, list)));
    expect(Math.max(...depths)).toBeGreaterThanOrEqual(5);
    const childFirst = lists.some((list) =>
      list.some((node, index) => list.findIndex((other) => other.id === node.parentId) > index),
    );
    expect(childFirst).toBe(true);
    for (const list of lists) expect(new Set(list.map((node) => node.id)).size).toBe(list.length);
  });

  it('makes graphs whose edges end on their nodes', async () => {
    await fc.assert(
      fc.property(arbitraries.graph(), ({ nodes, edges }) => {
        const ids = new Set(nodes.map((node) => node.id));
        return edges.every((edge) => ids.has(edge.source) && ids.has(edge.target));
      }),
      seed,
    );
  });

  it('makes viewports, ordered extents and handles', async () => {
    await fc.assert(
      fc.property(arbitraries.extent(), ([[x, y], [x2, y2]]) => x <= x2 && y <= y2),
      seed,
    );
    await fc.assert(
      fc.property(arbitraries.viewport(), arbitraries.transform(), (view, [, , k]) => view.zoom > 0 && k > 0),
      seed,
    );
    await fc.assert(
      fc.property(arbitraries.handleBounds('n0'), (bounds) =>
        [...(bounds.source ?? []), ...(bounds.target ?? [])].every((handle) => handle.nodeId === 'n0'),
      ),
      seed,
    );
  });

  it('makes change lists with every change type', async () => {
    const types = async (list: fc.Arbitrary<{ type: string }[]>): Promise<string[]> =>
      [...new Set((await fc.sample(list, seed)).flatMap((changes) => changes.map((change) => change.type)))].sort();
    expect(await types(arbitraries.nodeChanges(['n0']))).toEqual([
      'add',
      'data',
      'dimensions',
      'position',
      'remove',
      'replace',
      'select',
      'update',
    ]);
    expect(await types(arbitraries.edgeChanges(['e0']))).toEqual([
      'add',
      'data',
      'remove',
      'replace',
      'select',
      'update',
    ]);
  });

  it('makes no edges without nodes', async () => {
    expect(await fc.sample(arbitraries.edges([]), { numRuns: 1 })).toEqual([[]]);
  });
});
