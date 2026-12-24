import type { Edge, Node } from '@wireloom/core';
import * as fc from 'fast-check';
import type { Graph } from './graph';
import { collapseNode, expandNode } from './groups';
import { isMarked, nodeMark } from './marks';
import { settle } from './settle';

const options = {
  nodeOrigin: [0, 0] as [number, number],
  nodeExtent: [
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ] as [[number, number], [number, number]],
  measured: () => undefined,
};
const look = { size: { width: 100, height: 30 }, type: 'default' };

const position = fc.record({
  x: fc.double({ min: -1e4, max: 1e4, noNaN: true }),
  y: fc.double({ min: -1e4, max: 1e4, noNaN: true }),
});
const hidden = fc.option(fc.boolean(), { nil: undefined });

/** Nodes in each other, with edges in every direction, loops and circles. */
const graphs: fc.Arbitrary<Graph> = fc.integer({ min: 2, max: 9 }).chain((count) => {
  const index = fc.nat(count - 1);
  return fc.record({
    nodes: fc
      .array(fc.record({ position, hidden, parent: fc.option(index, { nil: undefined }) }), {
        minLength: count,
        maxLength: count,
      })
      .map((all) =>
        all.map(({ parent, hidden: isHidden, ...node }, at): Node => ({
          ...node,
          id: `n${String(at)}`,
          type: 'group',
          data: {},
          ...(isHidden !== undefined && { hidden: isHidden }),
          // A parent is in front of its children.
          ...(parent !== undefined && parent < at && { parentId: `n${String(parent)}` }),
        })),
      ),
    edges: fc.array(fc.record({ source: index, target: index, hidden }), { maxLength: 15 }).map((all) =>
      all.map(({ source, target, hidden: isHidden }, at): Edge => ({
        id: `e${String(at)}`,
        source: `n${String(source)}`,
        target: `n${String(target)}`,
        ...(isHidden !== undefined && { hidden: isHidden }),
      })),
    ),
  });
});
const actions = fc.array(
  fc.record({ node: fc.nat(8), by: fc.constantFrom('children' as const, 'edges' as const, undefined) }),
  { maxLength: 12 },
);

it('expanding everything, whatever was collapsed in which order, gives the diagram from before', () => {
  void fc.assert(
    fc.property(graphs, actions, (start, list) => {
      let graph = start;
      for (const { node, by } of list) {
        const id = `n${String(node)}`;
        graph = expandNode(graph, id, options) ?? collapseNode(graph, id, by, look, options) ?? graph;
        // What a write has left is in order, so the next look at it finds nothing to do.
        expect(settle(graph)).toBe(graph);
        const seen = new Set(graph.nodes.flatMap(({ id: each, hidden: isHidden }) => (isHidden ? [] : [each])));
        const before = new Map(start.nodes.map((each) => [each.id, each]));
        for (const edge of graph.edges) {
          if (edge.hidden) continue;
          // A line ends where it is seen, or at what the application has hidden itself.
          for (const end of [edge.source, edge.target]) {
            expect(seen.has(end) || before.get(end)?.hidden === true).toBe(true);
          }
        }
      }
      for (let open = true; open;) {
        open = false;
        for (const { id } of graph.nodes) {
          const next = expandNode(graph, id, options);
          if (next) graph = next;
          open ||= next !== undefined;
        }
      }
      expect(graph.nodes.some((node) => nodeMark(node)?.collapsed)).toBe(false);
      expect(graph).toEqual(start);
      expect([...graph.nodes, ...graph.edges].some(isMarked)).toBe(false);
    }),
    { numRuns: 500 },
  );
});
