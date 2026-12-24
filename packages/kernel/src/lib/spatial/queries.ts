/*
 * The questions of the library, asked of any SpatialIndex. An index of nodes is filled with
 * getNodeEntry; an index of edges with the bounding box of each edge.
 * Ported from xyflow packages/system/src/utils/graph.ts, packages/system/src/utils/edges/general.ts,
 * packages/system/src/xyhandle/utils.ts and packages/react/src/hooks/useReactFlow.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { getOverlappingArea, isRectObject, nodeToRect, rectToRendererRect } from '../geometry/index.js';
import {
  defaults,
  type HandleBounds,
  type HandleType,
  type InternalNode,
  type NodeBase,
  type Rect,
  type Transform,
  type XYPosition,
} from '../model/index.js';
import type { SpatialEntry, SpatialIndex } from './spatial.js';

/**
 * The entry of a node. A node that has no handle bounds yet or is being dragged is in every
 * rectangle, as upstream: the first needs rendering to be measured, the second must not vanish
 * under the pointer. Replace the entry whenever one of these facts changes.
 *
 * @param node - the node; the index returns this object
 * @example
 * ```ts
 * const index = new GridIndex<InternalNode>();
 * index.load(nodes.map(getNodeEntry));
 * const visible = getNodesInViewport(index, { x: 0, y: 0, width: 800, height: 600 }, [0, 0, 1]);
 * ```
 */
export function getNodeEntry<Item extends InternalNode<NodeBase>>(node: Item): SpatialEntry<Item> {
  return {
    id: node.id,
    rect: nodeToRect(node),
    value: node,
    always: !node.internals.handleBounds || node.dragging === true,
  };
}

/**
 * The nodes in a rectangle on the screen: what upstream's `getNodesInside` answers, from an index.
 * A hidden node is never returned.
 *
 * @param index - the nodes, as {@link getNodeEntry} makes them
 * @param pane - the rectangle in screen coordinates, relative to the flow container
 * @param transform - the transform of the viewport
 * @param partially - whether an overlap is enough; otherwise a node must be completely inside
 * @param excludeNonSelectableNodes - whether to leave out nodes with `selectable: false`
 */
export function getNodesInViewport<Item extends InternalNode<NodeBase>>(
  index: SpatialIndex<Item>,
  pane: Readonly<Rect>,
  transform: Readonly<Transform>,
  partially = true,
  excludeNonSelectableNodes = false,
): Item[] {
  return index
    .search(rectToRendererRect(pane, transform), partially)
    .map((entry) => entry.value)
    .filter((node) => !node.hidden && !(excludeNonSelectableNodes && node.selectable === false));
}

/** The rectangle meant by a target, and the id when it is a node; `undefined` when the index does not have it. */
function resolve<T>(
  index: Pick<SpatialIndex<T>, 'get'>,
  target: Readonly<{ id: string }> | Readonly<Rect>,
): { id?: string; rect: Readonly<Rect> } | undefined {
  if (isRectObject(target)) return { rect: target };
  return 'id' in target ? index.get(target.id) : undefined;
}

/** Upstream's rule for two rectangles: an overlap when `partially`, otherwise one contains the other. */
function intersects(a: Readonly<Rect>, b: Readonly<Rect>, partially: boolean): boolean {
  const overlap = getOverlappingArea(a, b);
  return (partially && overlap > 0) || overlap >= a.width * a.height || overlap >= b.width * b.height;
}

/**
 * The nodes that overlap a node or a rectangle, hidden nodes included. The node itself is not returned.
 *
 * @param index - the nodes, as {@link getNodeEntry} makes them
 * @param target - a node of the index, or a rectangle in flow coordinates
 * @param partially - whether an overlap is enough; otherwise one of the two must contain the other
 */
export function getIntersectingNodes<Item extends InternalNode<NodeBase>>(
  index: SpatialIndex<Item>,
  target: Readonly<{ id: string }> | Readonly<Rect>,
  partially = true,
): Item[] {
  const own = resolve(index, target);
  if (!own) return [];
  const { rect } = own;
  // Upstream's rule makes a rectangle without an area part of every node, wherever that is.
  const candidates = rect.width * rect.height > 0 ? index.search(rect, true) : index.entries();
  const nodes: Item[] = [];
  for (const entry of candidates) {
    if (entry.id !== own.id && intersects(entry.rect, rect, partially)) nodes.push(entry.value);
  }
  return nodes;
}

/**
 * Whether a node or a rectangle overlaps an area.
 *
 * @param index - the nodes, as {@link getNodeEntry} makes them, by id. A `Map` will do
 * @param target - a node of the index, or a rectangle in flow coordinates
 * @param area - the area, in flow coordinates
 * @param partially - whether an overlap is enough; otherwise one of the two must contain the other
 */
export function isNodeIntersecting<Item extends InternalNode<NodeBase>>(
  index: Pick<SpatialIndex<Item>, 'get'>,
  target: Readonly<{ id: string }> | Readonly<Rect>,
  area: Readonly<Rect>,
  partially = true,
): boolean {
  const own = resolve(index, target);
  return own !== undefined && intersects(own.rect, area, partially);
}

/**
 * The ids of the edges whose bounding box overlaps a rectangle. A box without a width or a height
 * counts as 1 wide or high, as in upstream's `isEdgeVisible`, so a straight line is found.
 *
 * @param index - one entry per edge, with the bounding box of the edge
 * @param rect - the rectangle, in flow coordinates
 */
export function getEdgesInRect<T>(index: SpatialIndex<T>, rect: Readonly<Rect>): string[] {
  const ids: string[] = [];
  for (const { id, rect: bounds, always } of index.search(rect, true)) {
    const box = { x: bounds.x, y: bounds.y, width: bounds.width || 1, height: bounds.height || 1 };
    if (always || getOverlappingArea(rect, box) > 0) ids.push(id);
  }
  return ids;
}

/**
 * The handle whose centre is closest to a point. Of several equally close handles one of the
 * opposite type wins, then the first. Only nodes that overlap the square of the radius plus
 * `defaults.closestHandleSearchDistance` around the point are searched, so a handle that lies far
 * outside its node is not found.
 *
 * A handle under the pointer does not win here; that is a rule of the connect session.
 *
 * @param index - the nodes, as {@link getNodeEntry} makes them
 * @param point - the point, in flow coordinates
 * @param radius - the largest distance, in flow units
 * @param from - the handle the connection starts at, which is never returned
 * @returns a copy of the handle with its centre in flow coordinates as `x` and `y`, or `null`
 */
export function getClosestHandle<Item extends InternalNode<NodeBase>>(
  index: SpatialIndex<Item>,
  point: Readonly<XYPosition>,
  radius: number,
  from: Readonly<{ nodeId: string; type: HandleType; id?: string | null }>,
): HandleBounds | null {
  const reach = radius + defaults.closestHandleSearchDistance;
  const area = { x: point.x - reach, y: point.y - reach, width: reach * 2, height: reach * 2 };
  let closest: HandleBounds | null = null;
  let shortest = Infinity;
  for (const { rect, value: node } of index.search(area, true)) {
    // The search also returns nodes without an area and nodes that are being dragged.
    if (!(getOverlappingArea(area, rect) > 0)) continue;
    const { positionAbsolute, handleBounds } = node.internals;
    for (const handles of [handleBounds?.source, handleBounds?.target]) {
      for (const handle of handles ?? []) {
        // A declared handle without a name has no id, a measured one has `null`.
        const isStart =
          handle.nodeId === from.nodeId && handle.type === from.type && (handle.id ?? null) === (from.id ?? null);
        if (isStart) continue;
        const x = handle.x + positionAbsolute.x + handle.width / 2;
        const y = handle.y + positionAbsolute.y + handle.height / 2;
        const distance = Math.sqrt((x - point.x) ** 2 + (y - point.y) ** 2);
        const isCloser = distance < shortest;
        const isPreferred = distance === shortest && closest?.type === from.type && handle.type !== from.type;
        if (distance <= radius && (isCloser || isPreferred)) {
          closest = { ...handle, x, y };
          shortest = distance;
        }
      }
    }
  }
  return closest;
}
