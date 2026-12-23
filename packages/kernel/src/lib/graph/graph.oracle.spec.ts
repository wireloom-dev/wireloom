import { arbitraries, differential, drag, graph as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import type {
  EdgeBase,
  InternalNode,
  NodeBase,
  NodeConnection,
  NodeGeometry,
  NodeOrigin,
  ZIndexMode,
} from '../model/index.js';
import * as kernel from './index.js';

// Every comparison is exact: the arithmetic has upstream's order.
const maybe = <T>(arbitrary: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(arbitrary, { nil: undefined });

// The two packages declare the same shapes; upstream's are mutable and name its enum types.
type UpstreamLookup = Parameters<typeof upstream.updateAbsolutePositions>[0];
type UpstreamParents = Parameters<typeof upstream.updateAbsolutePositions>[1];
type UpstreamNodes = Parameters<typeof upstream.adoptUserNodes>[0];
const upstreamNodes = (nodes: NodeBase[]): UpstreamNodes => nodes as unknown as UpstreamNodes;

type Options = {
  nodeOrigin: NodeOrigin;
  nodeExtent: [[number, number], [number, number]];
  elevateNodesOnSelect: boolean;
  zIndexMode: ZIndexMode;
};
const flowOptions = (zIndexMode: fc.Arbitrary<ZIndexMode>): fc.Arbitrary<Options> =>
  fc.record({
    nodeOrigin: arbitraries.nodeOrigin(),
    nodeExtent: arbitraries.extent(),
    elevateNodesOnSelect: fc.boolean(),
    zIndexMode,
  });
const anyMode = fc.constantFrom<ZIndexMode>('basic', 'auto', 'manual');

type Flow = { nodes: NodeBase[]; options: Options };
const flows = (options: { minLength?: number; maxLength?: number } = {}, mode = anyMode): fc.Arbitrary<Flow> =>
  fc.record({ nodes: arbitraries.hierarchy(options), options: flowOptions(mode) });

/** What upstream has after a change of the node list and of the options. */
function adopt({ nodes, options }: Flow): { lookup: UpstreamLookup; parents: UpstreamParents } {
  const lookup: UpstreamLookup = new Map();
  const parents: UpstreamParents = new Map();
  upstream.adoptUserNodes(upstreamNodes(nodes), lookup, parents, options);
  upstream.updateAbsolutePositions(lookup, parents, options);
  return { lookup, parents };
}

/** Every node resolved once, after its parent, the way a `computed` per node does it. */
function compose({ nodes, options }: Flow): Map<string, InternalNode<NodeBase>> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const children = kernel.indexChildren(nodes);
  const rootParents = kernel.indexRootParents(nodes);
  const done = new Map<string, NodeGeometry>();
  const resolve = (node: NodeBase): NodeGeometry => {
    const known = done.get(node.id);
    if (known) return known;
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    const geometry = kernel.resolveNodeGeometry(node, parent && resolve(parent), {
      ...options,
      rootParentIndex: rootParents.get(node.id),
      isParent: children.has(node.id),
    });
    done.set(node.id, geometry);
    return geometry;
  };
  return new Map(nodes.map((node) => [node.id, kernel.toInternalNode(node, resolve(node))]));
}

/** The second child of `a` sets upstream's count back, so `c` gets the number of `b` again. */
const sharedRootParentIndex = (zIndexMode: ZIndexMode): Flow => ({
  nodes: ['a', 'a1', 'b', 'b1', 'a2', 'c', 'c1'].map((id) => ({
    id,
    position: { x: 0, y: 0 },
    data: {},
    ...(id.length > 1 && { parentId: id.charAt(0) }),
  })),
  options: {
    nodeOrigin: [0, 0],
    nodeExtent: [
      [-1000, -1000],
      [1000, 1000],
    ],
    elevateNodesOnSelect: true,
    zIndexMode,
  },
});

describe('hierarchy against upstream', () => {
  for (const mode of ['basic', 'auto', 'manual'] as const) {
    // The whole internal node: absolute position, z, isParent, rootParentIndex, measured and the user node.
    differential(
      `graph.kernel.resolveNodeGeometry.${mode}`,
      flows({ maxLength: 20 }, fc.constant(mode)),
      compose,
      (flow) => adopt(flow).lookup,
      { runs: 500, examples: [sharedRootParentIndex(mode)] },
    );
  }
  differential(
    'graph.kernel.nodeGeometryBounds',
    flows(),
    (flow) => [...compose(flow).values()].map((node) => kernel.getNodesBounds([node])),
    (flow) => [...adopt(flow).lookup.values()].map((node) => upstream.getNodesBounds([node])),
  );
  differential(
    'graph.kernel.indexChildren',
    flows(),
    ({ nodes }) => new Map([...kernel.indexChildren(nodes)].sort().map(([id, children]) => [id, [...children]])),
    (flow) => new Map([...adopt(flow).parents].sort().map(([id, children]) => [id, [...children.keys()]])),
  );
  differential(
    'graph.kernel.isAncestorSelected',
    flows(),
    (flow) => flow.nodes.map((node) => kernel.isAncestorSelected(node.id, compose(flow))),
    (flow) => {
      const { lookup } = adopt(flow);
      return [...lookup.values()].map((node) => drag.isParentSelected(node, lookup));
    },
  );
  differential(
    'graph.kernel.expandParents',
    fc.record({
      flow: flows({ minLength: 2 }),
      moved: fc.array(fc.record({ index: fc.nat({ max: 11 }), rect: arbitraries.rect() }), { maxLength: 4 }),
      nodeOrigin: maybe(arbitraries.nodeOrigin()),
    }),
    ({ flow, moved, nodeOrigin }) => kernel.expandParents(expandChildren(flow.nodes, moved), compose(flow), nodeOrigin),
    ({ flow, moved, nodeOrigin }) => {
      const { lookup, parents } = adopt(flow);
      return upstream.handleExpandParent(expandChildren(flow.nodes, moved), lookup, parents, nodeOrigin);
    },
    { runs: 500 },
  );
});

/** The children that moved; a root among them names a parent that does not exist. */
function expandChildren(nodes: NodeBase[], moved: { index: number; rect: kernel.ExpandParentChild['rect'] }[]) {
  return moved.flatMap(({ index, rect }) => {
    const node = nodes[index % nodes.length];
    return node ? [{ id: node.id, parentId: node.parentId ?? 'missing', rect }] : [];
  });
}

const graphs = arbitraries.graph() as unknown as fc.Arbitrary<{ nodes: NodeBase[]; edges: EdgeBase[] }>;
const pick = fc.constantFrom('', 'missing', ...Array.from({ length: 12 }, (_, index) => `n${String(index)}`));
const anyValue = fc.oneof(
  fc.anything(),
  fc.record(
    {
      id: fc.string(),
      position: fc.anything(),
      source: fc.string(),
      target: fc.string(),
      internals: fc.anything(),
    },
    { requiredKeys: [] },
  ),
);

describe('graph helpers against upstream', () => {
  differential('graph.kernel.isNodeBase', anyValue, kernel.isNodeBase, upstream.isNodeBase, { runs: 300 });
  differential('graph.kernel.isEdgeBase', anyValue, kernel.isEdgeBase, upstream.isEdgeBase, { runs: 300 });
  differential('graph.kernel.isNode', anyValue, kernel.isNode, upstream.isNode, { runs: 300 });
  differential('graph.kernel.isEdge', anyValue, kernel.isEdge, upstream.isEdge, { runs: 300 });
  differential('graph.kernel.isInternalNodeBase', anyValue, kernel.isInternalNodeBase, upstream.isInternalNodeBase, {
    runs: 300,
  });
  differential(
    'graph.kernel.getIncomers',
    fc.record({ graph: graphs, id: pick }),
    ({ graph, id }) => kernel.getIncomers({ id }, graph.nodes, graph.edges),
    ({ graph, id }) => upstream.getIncomers({ id }, upstreamNodes(graph.nodes), graph.edges),
  );
  differential(
    'graph.kernel.getOutgoers',
    fc.record({ graph: graphs, id: pick }),
    ({ graph, id }) => kernel.getOutgoers({ id }, graph.nodes, graph.edges),
    ({ graph, id }) => upstream.getOutgoers({ id }, upstreamNodes(graph.nodes), graph.edges),
  );
  differential(
    'graph.kernel.getConnectedEdges',
    fc.record({ graph: graphs, count: fc.nat({ max: 4 }) }),
    ({ graph, count }) => kernel.getConnectedEdges(graph.nodes.slice(0, count), graph.edges),
    ({ graph, count }) => upstream.getConnectedEdges(upstreamNodes(graph.nodes.slice(0, count)), graph.edges),
  );
  differential(
    'graph.kernel.getNodesBounds',
    fc.record({
      flow: flows(),
      ids: fc.array(fc.record({ id: pick, as: fc.constantFrom('id', 'node', 'internal') })),
      withLookup: fc.boolean(),
      nodeOrigin: maybe(arbitraries.nodeOrigin()),
    }),
    ({ flow, ids, withLookup, nodeOrigin }) => {
      const nodeLookup = compose(flow);
      return kernel.getNodesBounds(mentions(flow.nodes, nodeLookup, ids), {
        nodeOrigin,
        nodeLookup: withLookup ? nodeLookup : undefined,
      });
    },
    ({ flow, ids, withLookup, nodeOrigin }) => {
      const { lookup } = adopt(flow);
      return upstream.getNodesBounds(mentions(upstreamNodes(flow.nodes), lookup, ids), {
        ...(nodeOrigin && { nodeOrigin }),
        ...(withLookup && { nodeLookup: lookup }),
      });
    },
    { runs: 300 },
  );
  differential(
    'graph.kernel.getInternalNodesBounds',
    fc.record({ flow: flows(), filtered: fc.boolean() }),
    ({ flow, filtered }) =>
      kernel.getInternalNodesBounds(compose(flow), { filter: filtered ? (node) => !node.hidden : undefined }),
    ({ flow, filtered }) =>
      upstream.getInternalNodesBounds(adopt(flow).lookup, filtered ? { filter: (node) => !node.hidden } : {}),
  );
  differential(
    'graph.kernel.getNodesInside',
    fc.record({
      flow: flows(),
      flags: fc.array(fc.record({ measured: fc.boolean(), dragging: fc.boolean() }), { minLength: 12, maxLength: 12 }),
      rect: arbitraries.rect(),
      transform: maybe(arbitraries.transform()),
      partially: maybe(fc.boolean()),
      excludeNonSelectable: maybe(fc.boolean()),
    }),
    ({ flow, flags, rect, transform, partially, excludeNonSelectable }) =>
      kernel
        .getNodesInside(withFlags(compose(flow), flags), rect, transform, partially, excludeNonSelectable)
        .map((node) => node.id),
    ({ flow, flags, rect, transform, partially, excludeNonSelectable }) =>
      upstream
        .getNodesInside(withFlags(adopt(flow).lookup, flags), rect, transform, partially, excludeNonSelectable)
        .map((node) => node.id),
    { runs: 500 },
  );
  differential(
    'graph.kernel.getElementsToRemove',
    fc.record({
      graph: graphs,
      nodeIds: maybe(fc.array(pick, { maxLength: 3 })),
      edgeIds: maybe(fc.array(fc.constantFrom('e0', 'e1', 'e2', 'e3', 'missing'), { maxLength: 3 })),
    }),
    ({ graph, nodeIds, edgeIds }) =>
      kernel.getElementsToRemove({
        nodesToRemove: nodeIds?.map((id) => ({ id })),
        edgesToRemove: edgeIds?.map((id) => ({ id })),
        ...graph,
      }),
    ({ graph, nodeIds, edgeIds }) => {
      // Upstream answers with a promise, but it calls the guard with its candidates before it waits.
      let candidates: unknown;
      void upstream.getElementsToRemove({
        nodesToRemove: nodeIds?.map((id) => ({ id })) ?? [],
        edgesToRemove: edgeIds?.map((id) => ({ id })) ?? [],
        nodes: upstreamNodes(graph.nodes),
        edges: graph.edges,
        onBeforeDelete: (elements) => {
          candidates = elements;
          return Promise.resolve(true);
        },
      });
      return candidates;
    },
    { runs: 500 },
  );
});

type Mention = { id: string; as: string };
/** The nodes of a list as ids, as user nodes and as internal nodes. */
function mentions<User, Internal>(
  nodes: (User & { id: string })[],
  lookup: ReadonlyMap<string, Internal>,
  ids: Mention[],
): (User | Internal | string)[] {
  return ids.map(({ id, as }) => {
    const node = as === 'node' ? nodes.find((candidate) => candidate.id === id) : undefined;
    return node ?? (as === 'internal' ? lookup.get(id) : undefined) ?? id;
  });
}

/** Marks some nodes as being dragged and gives some of them handles, which is what "measured" means here. */
function withFlags<Internal extends { internals: object }>(
  lookup: Map<string, Internal>,
  flags: { measured: boolean; dragging: boolean }[],
): Map<string, Internal> {
  return new Map(
    [...lookup].map(([id, node], index) => {
      const { measured, dragging } = flags[index] ?? { measured: true, dragging: false };
      const handleBounds = measured ? { source: null, target: null } : undefined;
      return [id, { ...node, dragging, internals: { ...node.internals, handleBounds } }];
    }),
  );
}

describe('node positions against upstream', () => {
  const moves = fc.record({
    flow: flows({ minLength: 1 }),
    index: fc.nat({ max: 11 }),
    nextPosition: arbitraries.position(),
    nodeOrigin: maybe(arbitraries.nodeOrigin()),
    nodeExtent: maybe(arbitraries.extent()),
    orphan: fc.boolean(),
  });
  type Move = typeof moves extends fc.Arbitrary<infer Value> ? Value : never;
  /** The arguments both sides take, and the list of errors they report. */
  const prepare = <Lookup extends Map<string, { parentId?: string }>>(move: Move, nodeLookup: Lookup) => {
    const nodeId = `n${String(move.index % move.flow.nodes.length)}`;
    const parentId = nodeLookup.get(nodeId)?.parentId;
    if (move.orphan && parentId) nodeLookup.delete(parentId);
    const errors: string[][] = [];
    const onError = (code: string, message: string): void => void errors.push([code, message]);
    return { nodeId, nodeLookup, errors, onError, nextPosition: move.nextPosition };
  };
  const optional = ({ nodeOrigin, nodeExtent }: Move) => ({
    ...(nodeOrigin && { nodeOrigin }),
    ...(nodeExtent && { nodeExtent }),
  });

  differential(
    'graph.kernel.calculateNodePosition',
    moves,
    (move) => {
      const { errors, ...input } = prepare(move, compose(move.flow));
      return { result: kernel.calculateNodePosition({ ...input, ...optional(move) }), errors };
    },
    (move) => {
      const { errors, ...input } = prepare(move, adopt(move.flow).lookup);
      return { result: drag.calculateNodePosition({ ...input, ...optional(move) }), errors };
    },
    { runs: 500 },
  );
  // Upstream has no function for the extent alone. It shows in where the corners of the plane are clamped to.
  differential(
    'graph.kernel.getNodeExtent',
    moves,
    (move) => {
      const { nodeId, nodeLookup } = prepare(move, compose(move.flow));
      const node = nodeLookup.get(nodeId);
      if (!node) throw new Error('the node is in the list');
      const infinite: Options['nodeExtent'] = [
        [-Infinity, -Infinity],
        [Infinity, Infinity],
      ];
      return kernel.getNodeExtent(node, nodeLookup, move.nodeExtent ?? infinite);
    },
    (move) => {
      const { nodeId, nodeLookup } = prepare(move, adopt(move.flow).lookup);
      const node = nodeLookup.get(nodeId);
      if (node) nodeLookup.set(nodeId, { ...node, measured: {} });
      const clampedFrom = (at: number): number[] => {
        const nextPosition = { x: at, y: at };
        const { x, y } = drag.calculateNodePosition({
          nodeId,
          nodeLookup,
          nextPosition,
          ...optional(move),
        }).positionAbsolute;
        return [x, y];
      };
      return [clampedFrom(-Infinity), clampedFrom(Infinity)];
    },
    { runs: 500 },
  );
  differential(
    'graph.kernel.changeParent',
    fc.record({ flow: flows({ minLength: 1 }), index: fc.nat({ max: 11 }), parentId: fc.option(pick) }),
    ({ flow, index, parentId }) => {
      const node = flow.nodes[index % flow.nodes.length];
      if (!node) throw new Error('the list is not empty');
      const moved = kernel.changeParent(node, parentId, compose(flow), flow.options.nodeOrigin);
      return moved === node ? null : { parentId: moved.parentId ?? null, ...moved.position };
    },
    ({ flow, index, parentId }) => {
      const nodeId = flow.nodes[index % flow.nodes.length]?.id ?? '';
      let result: unknown = null;
      upstream.changeParentNode(nodeId, adopt(flow).lookup, parentId, flow.options.nodeOrigin, ({ x, y }) => {
        result = { parentId, x, y };
      });
      return result;
    },
    { runs: 300 },
  );
});

type Lookup = Map<string, ReadonlyMap<string, NodeConnection>>;
const connects = (a: EdgeBase | undefined, b: EdgeBase | undefined): boolean =>
  a?.source === b?.source &&
  a?.target === b?.target &&
  (a?.sourceHandle ?? null) === (b?.sourceHandle ?? null) &&
  (a?.targetHandle ?? null) === (b?.targetHandle ?? null);

/** Applies a new edge list to a lookup as the edges that changed, which is what the runtime knows. */
function applyEdges(lookup: Lookup, before: EdgeBase[], after: EdgeBase[]): void {
  const differs = (list: EdgeBase[]) => (edge: EdgeBase) =>
    !connects(
      edge,
      list.find(({ id }) => id === edge.id),
    );
  kernel.updateConnectionLookup(lookup, after.filter(differs(before)), before.filter(differs(after)));
}

describe('connections against upstream', () => {
  const states = fc.record({
    before: arbitraries.edges(['n0', 'n1', 'n2']),
    after: arbitraries.edges(['n0', 'n1', 'n2']),
  });
  differential(
    'graph.kernel.getConnectionLookupKey',
    fc.record({
      type: fc.constantFrom('source' as const, 'target' as const, null, undefined),
      id: fc.constantFrom('h0', '', null, undefined),
    }),
    ({ type, id }) => kernel.getConnectionLookupKey('n0', type, id),
    ({ type, id }) => upstream.getConnectionLookupKey('n0', type, id),
  );
  differential(
    'graph.kernel.updateConnectionLookup',
    states,
    ({ before, after }) => {
      const lookup: Lookup = new Map();
      applyEdges(lookup, [], before);
      const first = new Map(lookup);
      applyEdges(lookup, before, after);
      return { first, second: lookup };
    },
    ({ before, after }) => {
      const lookup: Parameters<typeof upstream.updateConnectionLookup>[0] = new Map();
      const edges: Parameters<typeof upstream.updateConnectionLookup>[1] = new Map();
      upstream.updateConnectionLookup(lookup, edges, before);
      const first = new Map(lookup);
      upstream.updateConnectionLookup(lookup, edges, after);
      return { first, second: lookup };
    },
    { runs: 500 },
  );
  differential(
    'graph.kernel.connectionDifference',
    states,
    (input) => connectionDifference(input, kernel.areConnectionMapsEqual, kernel.handleConnectionChange),
    (input) =>
      connectionDifference(
        input,
        upstream.areConnectionMapsEqual as typeof kernel.areConnectionMapsEqual,
        upstream.handleConnectionChange as typeof kernel.handleConnectionChange,
      ),
    { runs: 300 },
  );
});

/** What was made and what was removed at each key, between two states of the edges. */
function connectionDifference(
  { before, after }: { before: EdgeBase[]; after: EdgeBase[] },
  equal: typeof kernel.areConnectionMapsEqual,
  change: typeof kernel.handleConnectionChange,
): unknown {
  const lookup: Lookup = new Map();
  applyEdges(lookup, [], before);
  const previous = new Map(lookup);
  applyEdges(lookup, before, after);
  const none = new Map<string, NodeConnection>();
  return [...new Set([...previous.keys(), ...lookup.keys()])].map((key) => {
    const a = previous.get(key);
    const b = lookup.get(key);
    const calls: unknown[] = [];
    change(b ?? none, a ?? none, (made) => calls.push(['made', made]));
    change(a ?? none, b ?? none, (removed) => calls.push(['removed', removed]));
    return { key, equal: equal(a, b), calls };
  });
}
