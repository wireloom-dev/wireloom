import { computed } from '@angular/core';
import {
  applyEdgeChanges,
  applyNodeChanges,
  resolveEdgeEndpoints,
  resolveNodeGeometry,
  type Edge,
  type EdgeChange,
  type EdgeEndpoints,
  type NodeChange,
  type NodeGeometry,
  type NodeHandleBounds,
  type TransactionChanges,
  type TransactionMeta,
} from '@wireloom/kernel';
import type { FlowRuntime } from '@wireloom/primitives';
import { carryPoints, type EdgeEnds, type Points } from './points';

type PathOptions = NonNullable<Edge['pathOptions']>;

/** What a gesture began with. Each of its frames starts from there, so a node that is dragged back leaves no trace. */
interface Start {
  readonly options: PathOptions;
  readonly ends: EdgeEnds;
  /** What the last frame has written. */
  readonly written: PathOptions;
}

const pointsOf = (edge: Edge | undefined): Points => edge?.pathOptions?.points ?? [];

/** Whether a change can move an end of an edge. A size the browser has measured is nothing anybody did. */
const canMove = (change: NodeChange): boolean =>
  change.type === 'position' ||
  change.type === 'update' ||
  change.type === 'replace' ||
  (change.type === 'dimensions' && change.setAttributes !== undefined && change.setAttributes !== false);

const byId = <Change extends { readonly id: string }>(changes: readonly Change[]): ReadonlyMap<string, Change[]> => {
  const groups = new Map<string, Change[]>();
  for (const change of changes) groups.set(change.id, [...(groups.get(change.id) ?? []), change]);
  return groups;
};

/** The handles of a node with another size, each at the same part of its side. The browser measures them later. */
function stretch(handles: NodeHandleBounds, from: NodeGeometry, to: NodeGeometry): NodeHandleBounds {
  const [before, after] = [from.dimensions, to.dimensions];
  if (before.width === after.width && before.height === after.height) return handles;
  const place = (at: number, size: number, was: number, is: number): number =>
    ((at + size / 2) * is) / (was || 1) - size / 2;
  const all = (list: NodeHandleBounds['source']): NodeHandleBounds['source'] =>
    list?.map((handle) => ({
      ...handle,
      x: place(handle.x, handle.width, before.width, after.width),
      y: place(handle.y, handle.height, before.height, after.height),
    })) ?? null;
  return { source: all(handles.source), target: all(handles.target) };
}

/**
 * Moves the control points of edges along when a node moves or an edge gets another end, in the transaction that does
 * it. So one undo takes back both.
 *
 * @param runtime - the services of the flow
 * @param isEditable - whether the points of an edge are the ones of this plugin
 * @returns the changes with the ones of the edges
 */
export function createEndsFollower(
  { nodes, edges, options }: FlowRuntime,
  isEditable: (edge: Edge) => boolean,
): (changes: TransactionChanges, meta: TransactionMeta) => TransactionChanges {
  const shaped = computed(() =>
    edges.ids().filter((id) => {
      const edge = edges.edge(id);
      return edge !== undefined && pointsOf(edge).length > 0 && isEditable(edge);
    }),
  );
  /** By the meta of a live transaction, which is one object from its first frame to its last. */
  const running = new WeakMap<TransactionMeta, Map<string, Start>>();

  return (changes, meta) => {
    // What is undone, redone or comes from another participant has the points in it.
    if (meta.origin === 'history' || meta.origin === 'remote') return changes;
    const nodeChanges = changes.nodeChanges.filter(canMove);
    const edgeChanges = changes.edgeChanges.filter(({ type }) => type !== 'select' && type !== 'data');
    if (nodeChanges.length + edgeChanges.length === 0 || shaped().length === 0) return changes;

    const moved = byId(nodeChanges);
    const rewritten = byId<EdgeChange>(edgeChanges);
    const places = new Map<string, NodeGeometry | undefined>();
    const placeAfter = (id: string): NodeGeometry | undefined => {
      if (places.has(id)) return places.get(id);
      const now = nodes.geometry(id);
      // First, so that a parent that is its own child ends here.
      places.set(id, now);
      const node = nodes.internalNode(id);
      if (!node) return now;
      const own = moved.get(id);
      const [next = node] = own ? applyNodeChanges([node], own) : [];
      const parent = next.parentId ? placeAfter(next.parentId) : undefined;
      if (!own && parent === (node.parentId ? nodes.geometry(node.parentId) : undefined)) return now;
      const place = resolveNodeGeometry({ ...next, measured: next.measured ?? node.measured }, parent, {
        nodeOrigin: options.get('nodeOrigin')(),
        nodeExtent: options.get('nodeExtent')(),
        elevateNodesOnSelect: false,
        zIndexMode: 'manual',
      });
      places.set(id, place);
      return place;
    };
    const endsOf = (
      edge: Edge,
      placeOf: (id: string) => NodeGeometry | undefined,
    ): EdgeEndpoints | null | undefined => {
      const [source, target] = [placeOf(edge.source), placeOf(edge.target)];
      if (!source || !target) return null;
      const handlesOf = (id: string, place: NodeGeometry): NodeHandleBounds | undefined => {
        const [handles, now] = [nodes.handles(id), nodes.geometry(id)];
        return handles && now && stretch(handles, now, place);
      };
      const [atSource, atTarget] = [handlesOf(edge.source, source), handlesOf(edge.target, target)];
      const handles = { ...(atSource && { source: atSource }), ...(atTarget && { target: atTarget }) };
      return resolveEdgeEndpoints(edge, source, target, handles, options.get('connectionMode')()).endpoints;
    };
    /** A reconnected edge has another id: it is removed, and added again with the very same points. */
    const edgeAfter = (edge: Edge): Edge | undefined => {
      const own = rewritten.get(edge.id);
      if (!own) return edge;
      const [next] = applyEdgeChanges([edge], own);
      if (next) return next;
      for (const change of edgeChanges) {
        if (change.type === 'add' && change.item.pathOptions?.points === edge.pathOptions?.points) return change.item;
      }
      return undefined;
    };

    const starts = meta.live ? (running.get(meta) ?? new Map<string, Start>()) : undefined;
    if (starts) running.set(meta, starts);
    const more = shaped().flatMap((id): EdgeChange[] => {
      const edge = edges.edge(id);
      const next = edge && edgeAfter(edge);
      const current = pointsOf(edge);
      // Whoever writes the points knows where they belong.
      if (!edge?.pathOptions || !next?.pathOptions || pointsOf(next) !== current) return [];
      const isStill =
        next === edge && [edge.source, edge.target].every((node) => placeAfter(node) === nodes.geometry(node));
      if (isStill) return [];
      const [from, to] = [endsOf(edge, (node) => nodes.geometry(node)), endsOf(next, placeAfter)];
      if (!from || !to) return [];
      const known = starts?.get(id);
      const start = known?.written === next.pathOptions ? known : { options: next.pathOptions, ends: from };
      const before = start.options.points ?? [];
      const points = carryPoints(before, start.ends, to);
      if (points === current) return [];
      // The very same options when nothing has moved in the end, so that nothing is left to undo.
      const pathOptions = points === before ? start.options : { ...next.pathOptions, points };
      starts?.set(id, { ...start, written: pathOptions });
      return [{ id: next.id, type: 'update', item: { pathOptions } }];
    });
    return more.length === 0 ? changes : { ...changes, edgeChanges: [...changes.edgeChanges, ...more] };
  };
}
