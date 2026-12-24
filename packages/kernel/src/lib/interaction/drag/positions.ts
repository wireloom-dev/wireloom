/*
 * The position pipeline of a drag: modifiers, then extents, then the changes with growing parents.
 * Ported from xyflow at 510a0c407862637b4ee4e8c43ef17174e770fce0: packages/system/src/xydrag/XYDrag.ts
 * (`updateNodes`), packages/react/src/store/index.ts (`updateNodePositions`) and
 * packages/react/src/hooks/useMoveSelectedNodes.ts.
 */
import { snapPosition } from '../../geometry/index.js';
import { calculateNodePosition, expandParents, getAncestorIds, type ExpandParentChild } from '../../graph/index.js';
import type {
  CoordinateExtent,
  DimensionChange,
  InternalNode,
  NodeChange,
  NodeOrigin,
  OnError,
  PositionChange,
  SnapGrid,
  XYPosition,
} from '../../model/index.js';
import type { DragModifier, SessionContext } from '../session/index.js';
import {
  calculateSnapOffset,
  getDragItemExtent,
  getGroupBox,
  isDraggable,
  isNotEmpty,
  toDragItem,
  type DragItem,
  type DraggedNode,
  type DraggedNodes,
} from './drag-items.js';

/** What moving nodes asks about the flow. */
export type MoveNodesGeometry = Readonly<{
  /** Every node by id, in the order of the flow. */
  nodes: ReadonlyMap<string, InternalNode>;
  /** The ids of the children of a node. Asked only when a parent grows to the left or to the top. */
  children: (parentId: string) => Iterable<string>;
}>;

/** The options that decide where a moved node lands, named as those of the flow. */
export type MoveNodesOptions = Readonly<{
  nodesDraggable: boolean;
  snapToGrid: boolean;
  snapGrid: Readonly<SnapGrid>;
  nodeExtent: CoordinateExtent;
  nodeOrigin: Readonly<NodeOrigin>;
  /** The modifiers of the application. They run after the grid and before the extents. */
  modifiers?: readonly DragModifier[] | undefined;
  /** Receives error 005 for a parent extent without a parent, and 015 for a node without a size. */
  onError?: OnError | undefined;
}>;

type Positions = ReadonlyMap<string, Readonly<XYPosition>>;
type Context = SessionContext<MoveNodesGeometry, MoveNodesOptions>;

/**
 * Snaps dragged positions to a grid: a single node to the nearest point, and several by one shared
 * offset, taken from the first of them, so that they keep their distances. A drag runs it by itself,
 * before all other modifiers, when `snapToGrid` is on.
 *
 * @param snapGrid - the size of a grid cell
 */
export function snapToGridModifier(snapGrid: Readonly<SnapGrid>): DragModifier {
  return (positions) => {
    if (positions.size === 1) return new Map(Array.from(positions, ([id, at]) => [id, snapPosition(at, snapGrid)]));
    let offset: XYPosition | undefined;
    const snapped = new Map<string, XYPosition>();
    for (const [id, { x, y }] of positions) {
      offset ??= calculateSnapOffset({ x, y }, snapGrid);
      // Whole numbers, as upstream, also when the grid has none.
      snapped.set(id, { x: Math.round(x + offset.x), y: Math.round(y + offset.y) });
    }
    return snapped;
  };
}

const proposedPosition = ({ distance }: DragItem, target: Readonly<XYPosition>): XYPosition => ({
  x: target.x - distance.x,
  y: target.y - distance.y,
});

/** What the grid and the modifiers of the application make of the proposed positions; empty without any. */
function modify(
  dragged: DraggedNodes,
  target: Readonly<XYPosition>,
  pointer: Readonly<XYPosition> | null,
  { geometry, options, viewport }: Context,
): Positions {
  const { snapToGrid, snapGrid, modifiers = [] } = options;
  const chain = snapToGrid ? [snapToGridModifier(snapGrid), ...modifiers] : modifiers;
  if (chain.length === 0) return new Map();
  const startPositions = new Map(dragged.map(({ item }) => [item.id, item.start.positionAbsolute]));
  const context = { nodes: geometry.nodes, startPositions, pointer, viewport };
  return chain.reduce<Positions>(
    (positions, modifier) => {
      const next = modifier(positions, context);
      return new Map(Array.from(positions, ([id, position]) => [id, next.get(id) ?? position]));
    },
    new Map(dragged.map(({ item }) => [item.id, proposedPosition(item, target)])),
  );
}

/**
 * Moves the dragged nodes to where the pointer wants them, as far as the modifiers and extents allow.
 *
 * @param dragged - the dragged nodes, as the last step left them
 * @param target - the point that keeps its distance to every node, in flow coordinates
 * @param pointer - what the modifiers get to know as the pointer
 * @param context - the flow and its options
 * @returns the nodes at their new place, and whether any of them has another position than before
 */
export function moveDragged(
  dragged: DraggedNodes,
  target: Readonly<XYPosition>,
  pointer: Readonly<XYPosition> | null,
  context: Context,
): { dragged: DraggedNodes; moved: boolean } {
  const { geometry, options } = context;
  const { nodeExtent, nodeOrigin, onError } = options;
  const positions = modify(dragged, target, pointer, context);
  const groupBox = getGroupBox(dragged);
  let moved = false;
  const place = ({ item, node }: DraggedNode): DraggedNode => {
    const next = calculateNodePosition({
      nodeId: item.id,
      nextPosition: positions.get(item.id) ?? proposedPosition(item, target),
      nodeLookup: geometry.nodes,
      nodeExtent: getDragItemExtent(item, groupBox, nodeExtent),
      nodeOrigin,
      onError,
    });
    moved ||= next.position.x !== item.position.x || next.position.y !== item.position.y;
    return { node, item: { ...item, ...next } };
  };
  const [first, ...others] = dragged;
  return { dragged: [place(first), ...others.map(place)], moved };
}

/** The changes of one step. */
export type MoveChanges = Readonly<{
  /** One change per dragged node. */
  positions: PositionChange[];
  /** What growing parents do to the parents and to their other children. */
  expansion: (PositionChange | DimensionChange)[];
}>;

/**
 * The changes that put the dragged nodes where they are now.
 *
 * @param dragged - the dragged nodes
 * @param dragging - the flag the nodes get
 * @param context - the flow and its options
 */
export function getMoveChanges(
  dragged: readonly DraggedNode[],
  dragging: boolean,
  { geometry, options }: Context,
): MoveChanges {
  const expanding: ExpandParentChild[] = [];
  const positions = dragged.map(({ item, node }): PositionChange => {
    const { id, position, positionAbsolute, measured } = item;
    const { expandParent, parentId } = node;
    if (!expandParent || !parentId) return { id, type: 'position', position, dragging };
    expanding.push({ id, parentId, rect: { ...positionAbsolute, ...measured } });
    // The parent moves instead of the child going to the left or to the top of it.
    const inside = { x: Math.max(0, position.x), y: Math.max(0, position.y) };
    return { id, type: 'position', position: inside, dragging };
  });
  return { positions, expansion: expand(expanding, geometry, options.nodeOrigin) };
}

/** `expandParents` without a look at any node but the parents, and their children when a parent moves. */
function expand(
  children: readonly ExpandParentChild[],
  geometry: MoveNodesGeometry,
  nodeOrigin: Readonly<NodeOrigin>,
): MoveChanges['expansion'] {
  const known = (ids: Iterable<string>): [string, InternalNode][] =>
    Array.from(ids).flatMap((id): [string, InternalNode][] => {
      const node = geometry.nodes.get(id);
      return node ? [[id, node]] : [];
    });
  const parents = known(new Set(children.map(({ parentId }) => parentId)));
  const changes = expandParents(children, new Map(parents), nodeOrigin);
  if (!changes.some(({ type }) => type === 'position')) return changes;
  const siblings = parents.flatMap(([id]) => known(geometry.children(id)));
  return expandParents(children, new Map([...parents, ...siblings]), nodeOrigin);
}

/**
 * Moves nodes by a delta without a pointer, as the arrow keys do. Snapping, modifiers, extents and
 * growing parents work as in a drag, for all nodes together. A node that cannot be dragged stays, and
 * one below another moved node moves with that one only.
 *
 * @param nodeIds - the ids of the nodes to move, in the order of the flow; the first one decides about
 *   the grid
 * @param delta - how far to move, in flow units
 * @param context - the flow, its options and the viewport, as a drag session takes them
 * @returns the changes, or an empty list when no node moves
 * @example
 * ```ts
 * const changes = moveNodes(selectedIds, { x: 5, y: 0 }, { geometry, options, viewport });
 * ```
 */
export function moveNodes(
  nodeIds: Iterable<string>,
  delta: Readonly<XYPosition>,
  context: SessionContext<MoveNodesGeometry, MoveNodesOptions>,
): NodeChange[] {
  const { geometry, options } = context;
  const moving = new Map<string, InternalNode>();
  for (const id of nodeIds) {
    const node = geometry.nodes.get(id);
    if (node && isDraggable(node, options.nodesDraggable)) moving.set(id, node);
  }
  const dragged = Array.from(moving.values())
    .filter(({ id }) => !getAncestorIds(id, geometry.nodes).some((ancestorId) => moving.has(ancestorId)))
    // A pointer at the origin that moves by the delta.
    .map((node) => ({ node, item: toDragItem(node, { x: 0, y: 0 }) }));
  if (!isNotEmpty(dragged)) return [];
  const next = moveDragged(dragged, delta, null, context);
  if (!next.moved) return [];
  const { positions, expansion } = getMoveChanges(next.dragged, false, context);
  return [...positions, ...expansion];
}
