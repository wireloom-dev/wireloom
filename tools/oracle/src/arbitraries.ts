/**
 * Generators of the shapes the kernel works on, in xyflow's data model. All values are plain data.
 */
import {
  Position,
  type CoordinateExtent,
  type EdgeBase,
  type EdgeChange,
  type HandleBounds,
  type HandleType,
  type NodeBase,
  type NodeChange,
  type NodeHandleBounds,
  type NodeOrigin,
  type Rect,
  type Box,
  type SnapGrid,
  type Transform,
  type Viewport,
  type XYPosition,
} from '@xyflow/system';
import * as fc from 'fast-check';

/** A finite coordinate; integers make edges that touch and coincide likely. */
export const coordinate = (): fc.Arbitrary<number> =>
  fc.oneof(fc.integer({ min: -1000, max: 1000 }), fc.double({ min: -10_000, max: 10_000, noNaN: true }));

/** A width or height, zero included. */
export const size = (): fc.Arbitrary<number> =>
  fc.oneof(fc.integer({ min: 0, max: 500 }), fc.double({ min: 0, max: 2000, noNaN: true }));

export const position = (): fc.Arbitrary<XYPosition> => fc.record({ x: coordinate(), y: coordinate() });

export const dimensions = (): fc.Arbitrary<{ width: number; height: number }> =>
  fc.record({ width: size(), height: size() });

export const rect = (): fc.Arbitrary<Rect> =>
  fc.record({ x: coordinate(), y: coordinate(), width: size(), height: size() });

export const box = (): fc.Arbitrary<Box> =>
  rect().map(({ x, y, width, height }) => ({ x, y, x2: x + width, y2: y + height }));

export const zoom = (): fc.Arbitrary<number> => fc.double({ min: 0.05, max: 8, noNaN: true });

export const viewport = (): fc.Arbitrary<Viewport> => fc.record({ x: coordinate(), y: coordinate(), zoom: zoom() });

export const transform = (): fc.Arbitrary<Transform> => fc.tuple(coordinate(), coordinate(), zoom());

export const snapGrid = (): fc.Arbitrary<SnapGrid> =>
  fc.tuple(fc.integer({ min: 1, max: 100 }), fc.integer({ min: 1, max: 100 }));

export const nodeOrigin = (): fc.Arbitrary<NodeOrigin> => {
  const part = fc.oneof(fc.constantFrom(0, 0.5, 1), fc.double({ min: 0, max: 1, noNaN: true }));
  return fc.tuple(part, part);
};

/** An ordered extent: finite, or unbounded as upstream's default. */
export const extent = (): fc.Arbitrary<CoordinateExtent> =>
  fc.oneof(
    {
      weight: 5,
      arbitrary: box().map(({ x, y, x2, y2 }): CoordinateExtent => [
        [x, y],
        [x2, y2],
      ]),
    },
    {
      weight: 1,
      arbitrary: fc.constant<CoordinateExtent>([
        [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY],
        [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
      ]),
    },
  );

/** Whether nodes carry `measured`, `width` and `height`. */
export type NodeSizes = 'always' | 'never' | 'mixed';

export interface NodeOptions {
  minLength?: number;
  maxLength?: number;
  sizes?: NodeSizes;
}

type NodeBody = Omit<NodeBase, 'id' | 'data'>;

function nodeBody(sizes: NodeSizes): fc.Arbitrary<NodeBody> {
  const flags = {
    selected: fc.boolean(),
    hidden: fc.boolean(),
    draggable: fc.boolean(),
    selectable: fc.boolean(),
    deletable: fc.boolean(),
    origin: nodeOrigin(),
    zIndex: fc.integer({ min: -10, max: 1000 }),
    extent: extent(),
  };
  const sized = {
    measured: dimensions(),
    width: size(),
    height: size(),
    initialWidth: size(),
    initialHeight: size(),
  };
  const plain = fc.record({ position: position(), ...flags }, { requiredKeys: ['position'] });
  if (sizes === 'never') return plain;
  const measures = fc.record(sized, { requiredKeys: sizes === 'always' ? ['measured'] : [] });
  return fc.tuple(plain, measures).map(([body, measure]) => ({ ...body, ...measure }));
}

/** Nodes without parents, with unique ids `n0`, `n1`, and so on. */
export function nodes(options: NodeOptions = {}): fc.Arbitrary<NodeBase[]> {
  const { minLength = 0, maxLength = 12, sizes = 'mixed' } = options;
  return fc
    .array(nodeBody(sizes), { minLength, maxLength })
    .map((bodies) => bodies.map((body, index) => ({ ...body, id: `n${String(index)}`, data: {} })));
}

/**
 * Nodes in a forest of any depth, in any order: a child may come before its parent. A shrunk
 * failure puts parents first again.
 */
export function hierarchy(options: NodeOptions = {}): fc.Arbitrary<NodeBase[]> {
  const { minLength = 0, maxLength = 12, sizes = 'mixed' } = options;
  const entry = fc.record({
    body: nodeBody(sizes),
    // 0: a root, 1: a child of the node before (long chains), 2: a child of any earlier node.
    kind: fc.integer({ min: 0, max: 2 }),
    pick: fc.nat(),
    order: fc.nat({ max: 1000 }),
    toParent: fc.boolean(),
    expandParent: fc.boolean(),
  });
  return fc.array(entry, { minLength, maxLength }).map((entries) =>
    entries
      .map(({ body, kind, pick, order, toParent, expandParent }, index) => {
        const node: NodeBase = { ...body, id: `n${String(index)}`, data: {} };
        if (kind !== 0 && index > 0) {
          node.parentId = `n${String(kind === 1 ? index - 1 : pick % index)}`;
          if (toParent) node.extent = 'parent';
          if (expandParent) node.expandParent = true;
        }
        return { node, order, index };
      })
      .sort((a, b) => a.order - b.order || a.index - b.index)
      .map(({ node }) => node),
  );
}

export interface EdgeOptions {
  maxLength?: number;
}

const handleId = (): fc.Arbitrary<string | null> => fc.constantFrom(null, 'h0', 'h1');

/** Edges between the given node ids, self loops and parallel edges included. */
export function edges(nodeIds: readonly string[], options: EdgeOptions = {}): fc.Arbitrary<EdgeBase[]> {
  if (nodeIds.length === 0) return fc.constant([]);
  const end = fc.constantFrom(...nodeIds);
  const edge = fc.record(
    {
      source: end,
      target: end,
      sourceHandle: handleId(),
      targetHandle: handleId(),
      selected: fc.boolean(),
      hidden: fc.boolean(),
      deletable: fc.boolean(),
      zIndex: fc.integer({ min: -10, max: 1000 }),
    },
    { requiredKeys: ['source', 'target'] },
  );
  return fc
    .array(edge, { maxLength: options.maxLength ?? 16 })
    .map((list) => list.map((body, index) => ({ ...body, id: `e${String(index)}` })));
}

/** A graph: a hierarchy and edges between its nodes. */
export function graph(options: NodeOptions & { maxEdges?: number } = {}): fc.Arbitrary<{
  nodes: NodeBase[];
  edges: EdgeBase[];
}> {
  return hierarchy(options).chain((list) =>
    edges(
      list.map((node) => node.id),
      { maxLength: options.maxEdges ?? 16 },
    ).map((connections) => ({ nodes: list, edges: connections })),
  );
}

export const sidePosition = (): fc.Arbitrary<Position> =>
  fc.constantFrom(Position.Left, Position.Top, Position.Right, Position.Bottom);

/** A measured handle of a node. */
export function handle(nodeId: string, type?: HandleType): fc.Arbitrary<HandleBounds> {
  return fc.record({
    id: handleId(),
    nodeId: fc.constant(nodeId),
    type: type ? fc.constant(type) : fc.constantFrom<HandleType>('source', 'target'),
    position: sidePosition(),
    x: coordinate(),
    y: coordinate(),
    width: size(),
    height: size(),
  });
}

/** The measured handles of a node, as `internals.handleBounds` holds them. */
export function handleBounds(nodeId: string): fc.Arbitrary<NodeHandleBounds> {
  const of = (type: HandleType): fc.Arbitrary<HandleBounds[] | null> =>
    fc.option(fc.array(handle(nodeId, type), { maxLength: 3 }));
  return fc.record({ source: of('source'), target: of('target') });
}

/** An id of the list, or one that is not in it: changes for unknown elements must be ignored. */
const anyId = (ids: readonly string[]): fc.Arbitrary<string> => fc.constantFrom(...ids, 'missing');

const data = (): fc.Arbitrary<Record<string, unknown>> =>
  fc.dictionary(fc.constantFrom('a', 'b', 'c'), fc.integer(), { maxKeys: 3, noNullPrototype: true });

/** A change list for nodes with these ids, every change type included. */
export function nodeChanges(ids: readonly string[], options: { maxLength?: number } = {}): fc.Arbitrary<NodeChange[]> {
  const id = anyId(ids);
  const item = (nodeId: fc.Arbitrary<string>): fc.Arbitrary<NodeBase> =>
    fc.record({ id: nodeId, position: position(), data: data() });
  const change: fc.Arbitrary<NodeChange> = fc.oneof(
    fc.record(
      { id, type: fc.constant('position' as const), position: position(), dragging: fc.boolean() },
      { requiredKeys: ['id', 'type'] },
    ),
    fc.record(
      {
        id,
        type: fc.constant('dimensions' as const),
        dimensions: dimensions(),
        resizing: fc.boolean(),
        setAttributes: fc.constantFrom(true, false, 'width' as const, 'height' as const),
      },
      { requiredKeys: ['id', 'type'] },
    ),
    fc.record({ id, type: fc.constant('select' as const), selected: fc.boolean() }),
    fc.record({ id, type: fc.constant('remove' as const) }),
    fc
      .record({ item: item(fc.constantFrom('a0', 'a1', 'a2')), index: fc.nat({ max: 12 }) }, { requiredKeys: ['item'] })
      .map((add) => ({ ...add, id: add.item.id, type: 'add' as const })),
    item(id).map((next) => ({ id: next.id, type: 'replace' as const, item: next })),
    fc.record({ id, type: fc.constant('update' as const), item: fc.record({ zIndex: fc.integer() }) }),
    fc.record({ id, type: fc.constant('data' as const), data: data() }),
    fc.record({ id, type: fc.constant('data' as const), data: data(), replace: fc.constant(true as const) }),
  );
  return fc.array(change, { maxLength: options.maxLength ?? 8 });
}

/** A change list for edges with these ids, every change type included. */
export function edgeChanges(ids: readonly string[], options: { maxLength?: number } = {}): fc.Arbitrary<EdgeChange[]> {
  const id = anyId(ids);
  const item = (edgeId: fc.Arbitrary<string>): fc.Arbitrary<EdgeBase> =>
    fc.record({ id: edgeId, source: fc.constant('n0'), target: fc.constant('n1') });
  const change: fc.Arbitrary<EdgeChange> = fc.oneof(
    fc.record({ id, type: fc.constant('select' as const), selected: fc.boolean() }),
    fc.record({ id, type: fc.constant('remove' as const) }),
    fc
      .record({ item: item(fc.constantFrom('a0', 'a1', 'a2')), index: fc.nat({ max: 16 }) }, { requiredKeys: ['item'] })
      .map((add) => ({ ...add, id: add.item.id, type: 'add' as const })),
    item(id).map((next) => ({ id: next.id, type: 'replace' as const, item: next })),
    fc.record({ id, type: fc.constant('update' as const), item: fc.record({ zIndex: fc.integer() }) }),
    fc.record({ id, type: fc.constant('data' as const), data: data() }),
  );
  return fc.array(change, { maxLength: options.maxLength ?? 8 });
}
