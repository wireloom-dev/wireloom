/*
 * The nodes a drag moves, with what is remembered about each of them. Ported from xyflow
 * packages/system/src/xydrag/utils.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { boxToRect, getBoundsOfBoxesInto, rectToBox, snapPosition } from '../../geometry/index.js';
import { isAncestorSelected } from '../../graph/index.js';
import type { Box, CoordinateExtent, Dimensions, InternalNode, Node, SnapGrid, XYPosition } from '../../model/index.js';

/** What a drag remembers about one of its nodes. */
export type DragItem = Readonly<{
  id: string;
  /** Where the drag has put the node, relative to its parent and origin. */
  position: Readonly<XYPosition>;
  /** The same for its top left corner, in flow coordinates. */
  positionAbsolute: Readonly<XYPosition>;
  /** From the top left corner to the pointer when the drag began. */
  distance: Readonly<XYPosition>;
  /** Where the node was when the drag began. */
  start: Readonly<{ position: Readonly<XYPosition>; positionAbsolute: Readonly<XYPosition> }>;
  /** The extent of the node itself when the drag began. */
  extent?: 'parent' | CoordinateExtent | null | undefined;
  /** The measured size when the drag began, 0 when there was none. */
  measured: Readonly<Dimensions>;
}>;

/** A dragged node as the drag has it and as the flow has it now. */
export type DraggedNode = Readonly<{ item: DragItem; node: InternalNode }>;

/** At least one dragged node, in the order of the flow. */
export type DraggedNodes = readonly [DraggedNode, ...DraggedNode[]];

/** Whether anything is left to drag. */
export const isNotEmpty = (dragged: readonly DraggedNode[]): dragged is DraggedNodes => dragged.length > 0;

/** Whether a node can be dragged; its own `draggable` wins. */
export const isDraggable = (node: InternalNode, nodesDraggable: boolean): boolean => node.draggable ?? nodesDraggable;

/** A node at the moment a drag takes it. */
export function toDragItem(node: InternalNode, pointer: Readonly<XYPosition>): DragItem {
  const { id, position, extent, measured } = node;
  const { positionAbsolute } = node.internals;
  return {
    id,
    position,
    positionAbsolute,
    distance: { x: pointer.x - positionAbsolute.x, y: pointer.y - positionAbsolute.y },
    start: { position, positionAbsolute },
    extent,
    measured: { width: measured.width ?? 0, height: measured.height ?? 0 },
  };
}

/**
 * The nodes a drag moves: the selected ones and the pressed one, without those below a selected node.
 *
 * @param nodes - all nodes by id
 * @param nodesDraggable - whether a node can be dragged that does not say so itself
 * @param pointer - the pointer in flow coordinates
 * @param nodeId - the pressed node, `null` for the nodes-selection box
 * @param onlyPressed - whether the pressed node moves alone
 */
export function getDragItems(
  nodes: ReadonlyMap<string, InternalNode>,
  nodesDraggable: boolean,
  pointer: Readonly<XYPosition>,
  nodeId: string | null,
  onlyPressed: boolean,
): DragItem[] {
  const items: DragItem[] = [];
  for (const node of nodes.values()) {
    const isPressed = node.id === nodeId;
    const isDragged = onlyPressed ? isPressed : (isPressed || node.selected) && !isAncestorSelected(node.id, nodes);
    if (isDragged && isDraggable(node, nodesDraggable)) items.push(toDragItem(node, pointer));
  }
  return items;
}

/** The box around several dragged nodes, `null` for a single one, which needs no shift of its extent. */
export function getGroupBox(dragged: DraggedNodes): Box | null {
  if (dragged.length === 1) return null;
  const boxOf = ({ item: { positionAbsolute, measured } }: DraggedNode): Box =>
    rectToBox({ ...positionAbsolute, ...measured });
  const box = boxOf(dragged[0]);
  for (const other of dragged) getBoundsOfBoxesInto(box, box, boxOf(other));
  // By way of a rectangle, as upstream, so that the rounding is the same.
  return rectToBox(boxToRect(box));
}

/**
 * The extent of the flow for one node of a group: shifted by the place of the node in the group, so
 * that all of them stop when the group reaches the border.
 *
 * @param item - the dragged node; one with an extent of its own gets no shift
 * @param groupBox - the box around the dragged nodes, `null` for a single one
 * @param nodeExtent - the extent of the flow
 */
export function getDragItemExtent(
  item: DragItem,
  groupBox: Readonly<Box> | null,
  nodeExtent: CoordinateExtent,
): CoordinateExtent {
  if (!groupBox || item.extent) return nodeExtent;
  const { positionAbsolute, measured } = item;
  return [
    [positionAbsolute.x - groupBox.x + nodeExtent[0][0], positionAbsolute.y - groupBox.y + nodeExtent[0][1]],
    [
      positionAbsolute.x + measured.width - groupBox.x2 + nodeExtent[1][0],
      positionAbsolute.y + measured.height - groupBox.y2 + nodeExtent[1][1],
    ],
  ];
}

/**
 * How far a group moves so that its first node lands on the grid.
 *
 * @param first - the proposed absolute position of the first node
 * @param snapGrid - the size of a grid cell
 */
export function calculateSnapOffset(first: Readonly<XYPosition>, snapGrid: Readonly<SnapGrid>): XYPosition {
  const snapped = snapPosition(first, snapGrid);
  return { x: snapped.x - first.x, y: snapped.y - first.y };
}

/** The nodes as the events of a drag carry them. */
export type DragEventNodes = Readonly<{
  /** The pressed node, or the first of the list when the nodes-selection box is dragged. */
  node: Node;
  /** Every dragged node. */
  nodes: Node[];
}>;

/**
 * The nodes for the events of a drag, where the drag has put them.
 *
 * @param dragged - the dragged nodes
 * @param pressed - the pressed node, which need not be dragged itself; `undefined` for the
 *   nodes-selection box
 * @param dragging - the flag the nodes carry
 */
export function getEventNodes(
  dragged: DraggedNodes,
  pressed: InternalNode | undefined,
  dragging: boolean,
): DragEventNodes {
  const at = (node: InternalNode, position: XYPosition): Node => ({ ...node.internals.userNode, position, dragging });
  const [first, ...others] = dragged;
  const firstNode = at(first.node, first.item.position);
  const own = dragged.find(({ item }) => item.id === pressed?.id);
  return {
    node: pressed ? at(pressed, own?.item.position ?? pressed.internals.userNode.position) : firstNode,
    nodes: [firstNode, ...others.map(({ node, item }) => at(node, item.position))],
  };
}
