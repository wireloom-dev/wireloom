import {
  arbitraries,
  differential,
  edges as upstreamEdges,
  geometry as upstreamGeometry,
  graph as upstreamGraph,
  handle as upstreamHandle,
} from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import type { HandleBounds, InternalNode, NodeBase, NodeHandleBounds, Rect } from '../model/index.js';
import * as kernel from './index.js';

type TestNode = InternalNode<NodeBase>;
type Lookup = Parameters<typeof upstreamGraph.getNodesInside>[0];
type UpstreamNode = Lookup extends Map<string, infer Value> ? Value : never;

// Every query runs on both indexes: the reference decides, and the default must not be wrong either.
const indexes = [
  ['linear', () => new kernel.LinearIndex<TestNode>()],
  ['grid', () => new kernel.GridIndex<TestNode>()],
] as const;
const options = { runs: 300 };

const asLookup = (nodes: readonly TestNode[]): Lookup =>
  new Map(nodes.map((node) => [node.id, node as unknown as UpstreamNode]));
const idsOf = (nodes: readonly { id: string }[]): string[] => nodes.map((node) => node.id);

/** Internal nodes with all the facts the queries read. */
function internalNodes(handlesOf: (id: string) => fc.Arbitrary<NodeHandleBounds>): fc.Arbitrary<TestNode[]> {
  return arbitraries.nodes({ maxLength: 30 }).chain((nodes) =>
    fc.tuple(
      ...nodes.map((node) =>
        fc
          .record({
            handleBounds: fc.option(handlesOf(node.id), { nil: undefined, freq: 6 }),
            dragging: fc.constantFrom(undefined, false, false, false, true),
          })
          .map(({ handleBounds, dragging }): TestNode => ({
            ...node,
            ...(dragging === undefined ? {} : { dragging }),
            measured: node.measured ?? {},
            internals: {
              positionAbsolute: node.position,
              z: 0,
              userNode: node,
              isParent: false,
              ...(handleBounds && { handleBounds }),
            },
          })),
      ),
    ),
  );
}

// Whole numbers in a small area, so that several handles are equally close to the point.
const small = fc.integer({ min: -3, max: 3 }).map((n) => n * 10);
const closeHandles = (nodeId: string): fc.Arbitrary<NodeHandleBounds> => {
  const of = (type: 'source' | 'target'): fc.Arbitrary<HandleBounds[]> =>
    fc.array(
      fc.record({
        id: fc.constantFrom(null, 'h0', 'h1'),
        nodeId: fc.constant(nodeId),
        type: fc.constant(type),
        position: arbitraries.sidePosition(),
        x: small,
        y: small,
        width: fc.constantFrom(0, 10, 20),
        height: fc.constantFrom(0, 10, 20),
      }),
      { maxLength: 4 },
    );
  return fc.record({ source: of('source'), target: of('target') });
};
const closeNodes = internalNodes(closeHandles).map((nodes) =>
  nodes.map((node, place): TestNode => {
    const positionAbsolute = { x: (place % 4) * 10, y: (place % 3) * 10 };
    return { ...node, internals: { ...node.internals, positionAbsolute } };
  }),
);
const spreadNodes = internalNodes((id) => arbitraries.handleBounds(id));
const from = fc.record({
  nodeId: fc.nat({ max: 5 }).map((n) => `n${String(n)}`),
  type: fc.constantFrom('source' as const, 'target' as const),
  id: fc.constantFrom(null, 'h0', 'h1'),
});
const anyTarget = (nodes: readonly TestNode[]): fc.Arbitrary<{ id: string } | Rect> =>
  fc.oneof(
    arbitraries.rect(),
    fc.constantFrom('missing', ...idsOf(nodes)).map((id) => ({ id })),
  );

/** The rules of `useReactFlow`, which is a hook and cannot be called here, on upstream's own area. */
function upstreamIntersects(a: Rect, b: Rect, partially: boolean): boolean {
  const overlap = upstreamGeometry.getOverlappingArea(a, b);
  return (partially && overlap > 0) || overlap >= a.width * a.height || overlap >= b.width * b.height;
}
const upstreamRect = (node: TestNode): Rect => upstreamGeometry.nodeToRect(node as unknown as UpstreamNode);
const upstreamTarget = (nodes: readonly TestNode[], target: { id: string } | Rect): Rect | undefined =>
  'id' in target ? nodes.filter(({ id }) => id === target.id).map(upstreamRect)[0] : target;

describe.each(indexes)('queries on the %s index against upstream', (kind, create) => {
  const indexOf = (nodes: readonly TestNode[]): kernel.SpatialIndex<TestNode> => {
    const index = create();
    index.load(nodes.map(kernel.getNodeEntry));
    return index;
  };

  differential(
    `spatial.${kind}.getNodesInViewport`,
    fc.record({
      nodes: spreadNodes,
      pane: arbitraries.rect(),
      transform: arbitraries.transform(),
      partially: fc.boolean(),
      excludeNonSelectable: fc.boolean(),
    }),
    ({ nodes, pane, transform, partially, excludeNonSelectable }) =>
      idsOf(kernel.getNodesInViewport(indexOf(nodes), pane, transform, partially, excludeNonSelectable)),
    ({ nodes, pane, transform, partially, excludeNonSelectable }) =>
      idsOf(upstreamGraph.getNodesInside(asLookup(nodes), pane, transform, partially, excludeNonSelectable)),
    options,
  );

  differential(
    `spatial.${kind}.getIntersectingNodes`,
    spreadNodes.chain((nodes) =>
      fc.record({ nodes: fc.constant(nodes), target: anyTarget(nodes), partially: fc.boolean() }),
    ),
    ({ nodes, target, partially }) => idsOf(kernel.getIntersectingNodes(indexOf(nodes), target, partially)),
    ({ nodes, target, partially }) => {
      const rect = upstreamTarget(nodes, target);
      if (!rect) return [];
      const others = nodes.filter((node) => !('id' in target) || node.id !== target.id);
      return idsOf(others.filter((node) => upstreamIntersects(upstreamRect(node), rect, partially)));
    },
    options,
  );

  differential(
    `spatial.${kind}.isNodeIntersecting`,
    spreadNodes.chain((nodes) =>
      fc.record({
        nodes: fc.constant(nodes),
        target: anyTarget(nodes),
        area: arbitraries.rect(),
        partially: fc.boolean(),
      }),
    ),
    ({ nodes, target, area, partially }) => kernel.isNodeIntersecting(indexOf(nodes), target, area, partially),
    ({ nodes, target, area, partially }) => {
      const rect = upstreamTarget(nodes, target);
      return rect !== undefined && upstreamIntersects(rect, area, partially);
    },
    options,
  );

  differential(
    `spatial.${kind}.getEdgesInRect`,
    fc.record({
      pairs: fc.array(fc.tuple(arbitraries.rect(), arbitraries.rect()), { maxLength: 20 }),
      rect: arbitraries.rect(),
    }),
    ({ pairs, rect }) => {
      const index = kind === 'linear' ? new kernel.LinearIndex<null>() : new kernel.GridIndex<null>();
      index.load(
        pairs.map(([a, b], n) => ({ id: String(n), rect: upstreamGeometry.getBoundsOfRects(a, b), value: null })),
      );
      return kernel.getEdgesInRect(index, rect);
    },
    ({ pairs, rect }) => {
      const nodeAt = ({ x, y, width, height }: Rect): UpstreamNode => {
        const node = { id: 'n', position: { x: 0, y: 0 }, data: {}, measured: { width, height } };
        return { ...node, internals: { positionAbsolute: { x, y }, z: 0, userNode: node, isParent: false } };
      };
      return pairs.flatMap(([a, b], n) => {
        const { width, height } = rect;
        const edge = { sourceNode: nodeAt(a), targetNode: nodeAt(b), width, height };
        const isVisible = upstreamEdges.isEdgeVisible({ ...edge, transform: [-rect.x, -rect.y, 1] });
        return isVisible ? [String(n)] : [];
      });
    },
    options,
  );

  for (const [layout, nodes, point, radius] of [
    ['spread', spreadNodes, arbitraries.position(), fc.integer({ min: 0, max: 1500 })],
    ['close', closeNodes, fc.record({ x: small, y: small }), fc.constantFrom(0, 10, 20, 50)],
  ] as const) {
    differential(
      `spatial.${kind}.getClosestHandle.${layout}`,
      fc.record({ nodes, point, radius, from }),
      (input) => kernel.getClosestHandle(indexOf(input.nodes), input.point, input.radius, input.from),
      (input) => upstreamHandle.getClosestHandle(input.point, input.radius, asLookup(input.nodes), input.from),
      options,
    );
  }
});
