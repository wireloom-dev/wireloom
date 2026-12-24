import {
  applyChangesToMap,
  resolveEdgeEndpoints,
  resolveNodeGeometry,
  type Edge,
  type EdgeEndpoints,
  type Node,
  type NodeGeometry,
  type TransactionChanges,
} from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';

/** The nodes and edges of a flow, as they are or as they will be. */
export interface FlowView {
  node(id: string): Node | undefined;
  geometry(id: string): NodeGeometry | undefined;
  /** The edge with the default options filled in. */
  edge(id: string): Edge | undefined;
  /** Where an edge starts and ends, unless that is not known. */
  ends(id: string): EdgeEndpoints | undefined;
}

/** A flow as it will be, and what of it will be different. */
export interface FlowAfter extends FlowView {
  /** The nodes that change, and the ones inside of them. */
  readonly nodeIds: ReadonlySet<string>;
  /** The edges that change, and the ones at these nodes. */
  readonly edgeIds: ReadonlySet<string>;
}

export const viewOf = ({ nodes, edges }: FlowRuntime): FlowView => ({
  node: (id) => nodes.node(id),
  geometry: (id) => nodes.geometry(id),
  edge: (id) => edges.edge(id),
  ends: (id) => edges.endpoints(id),
});

/** Looks up elements as changes will leave them. */
function withChanges<T, C extends { readonly id: string }>(
  changes: readonly C[],
  current: (id: string) => T | undefined,
  apply: (elements: Map<string, T>, changes: readonly C[]) => void,
): (id: string) => T | undefined {
  const after = new Map<string, T>();
  const ids = new Set(changes.map(({ id }) => id));
  for (const id of ids) {
    const element = current(id);
    if (element) after.set(id, element);
  }
  apply(after, changes);
  return (id) => (ids.has(id) ? after.get(id) : current(id));
}

/**
 * The flow as changes will leave it, computed for what they touch and for nothing else. An interceptor sees the
 * changes before the state does.
 */
export function viewAfter(
  { nodes, edges, options }: FlowRuntime,
  { nodeChanges, edgeChanges }: Pick<TransactionChanges, 'nodeChanges' | 'edgeChanges'>,
): FlowAfter {
  const nodeAfter = withChanges(
    nodeChanges,
    (id) => nodes.node(id),
    (all: Map<string, Node>, changes) => {
      applyChangesToMap(all, changes);
    },
  );
  const edgeAfter = withChanges(
    edgeChanges,
    (id) => edges.edge(id),
    (all: Map<string, Edge>, changes) => {
      applyChangesToMap(all, changes);
    },
  );
  const nodeIds = new Set(nodeChanges.map(({ id }) => id));
  const edgeIds = new Set(edgeChanges.map(({ id }) => id));
  // A set yields what is added to it during the loop.
  for (const id of nodeIds) for (const child of nodes.children(id)) nodeIds.add(child);
  for (const nodeId of nodeIds) for (const { edgeId } of edges.connections({ nodeId })) edgeIds.add(edgeId);

  const resized = new Set(nodeChanges.flatMap(({ type, id }) => (type === 'dimensions' ? [id] : [])));
  const known = new Map<string, NodeGeometry | undefined>();
  const defaults = options.get('defaultEdgeOptions')();
  const settings = {
    nodeOrigin: options.get('nodeOrigin')(),
    nodeExtent: options.get('nodeExtent')(),
    // The stacking order does not matter here.
    elevateNodesOnSelect: false,
    zIndexMode: 'manual',
  } as const;

  const view: FlowAfter = {
    nodeIds,
    edgeIds,
    node: nodeAfter,
    geometry: (id) => {
      if (!nodeIds.has(id)) return nodes.geometry(id);
      if (known.has(id)) return known.get(id);
      // Ends a circle of parents.
      known.set(id, undefined);
      const node = nodeAfter(id);
      if (!node) return undefined;
      const parent = node.parentId === undefined ? undefined : view.geometry(node.parentId);
      // What the browser has measured wins over what the node says.
      const size = resized.has(id) ? undefined : nodes.measured(id);
      const geometry = resolveNodeGeometry(size ? { ...node, measured: size } : node, parent, settings);
      known.set(id, geometry);
      return geometry;
    },
    edge: (id) => {
      const edge = edgeAfter(id);
      return edge && { ...defaults, ...edge };
    },
    ends: (id) => {
      const edge = view.edge(id);
      const source = edge && view.geometry(edge.source);
      const target = edge && view.geometry(edge.target);
      const from = edge && nodes.handles(edge.source);
      const to = edge && nodes.handles(edge.target);
      if (!source || !target || !from || !to) return undefined;
      const mode = options.get('connectionMode')();
      return resolveEdgeEndpoints(edge, source, target, { source: from, target: to }, mode).endpoints ?? undefined;
    },
  };
  return view;
}
