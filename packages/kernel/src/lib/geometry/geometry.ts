/*
 * Points, rectangles, boxes and node rectangles, under xyflow's names and with xyflow's results.
 * Ported from xyflow packages/system/src/utils/general.ts and graph.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0. The arithmetic is in into.ts.
 */
import type {
  Box,
  CoordinateExtent,
  Dimensions,
  InternalNode,
  NodeBase,
  NodeOrigin,
  Rect,
  SnapGrid,
  Transform,
  XYPosition,
} from '../model/index.js';
import {
  boxToRectInto,
  clampPositionInto,
  clampPositionToParentInto,
  evaluateAbsolutePositionInto,
  getBoundsOfBoxesInto,
  getBoundsOfRectsInto,
  getNodeDimensionsInto,
  getNodePositionWithOriginInto,
  nodeToBoxInto,
  nodeToRectInto,
  pointToRendererPointInto,
  rectToBoxInto,
  rendererPointToPointInto,
  snapPositionInto,
  type SizedNode,
} from './into.js';
import { isNumeric } from './numbers.js';

const emptyPoint = (): XYPosition => ({ x: 0, y: 0 });
const emptyRect = (): Rect => ({ x: 0, y: 0, width: 0, height: 0 });
const emptyBox = (): Box => ({ x: 0, y: 0, x2: 0, y2: 0 });

/**
 * Keeps a position inside an extent. A node that is larger than the extent is aligned with its
 * bottom right corner.
 *
 * @param position - the top left corner, the zero point by default
 * @param extent - the area the node must stay in
 * @param dimensions - the size of the node, so that its far sides stay inside too
 */
export function clampPosition(
  position: Readonly<XYPosition> | undefined,
  extent: CoordinateExtent,
  dimensions?: Readonly<Partial<Dimensions>>,
): XYPosition {
  return clampPositionInto(emptyPoint(), position, extent, dimensions);
}

/**
 * Keeps a child inside the rectangle of its parent.
 *
 * @param position - the absolute position of the child
 * @param dimensions - the size of the child
 * @param parent - the parent, with its absolute position
 * @returns the absolute position of the child
 */
export function clampPositionToParent<NodeType extends NodeBase>(
  position: Readonly<XYPosition>,
  dimensions: Readonly<Dimensions>,
  parent: InternalNode<NodeType>,
): XYPosition {
  return clampPositionToParentInto(emptyPoint(), position, dimensions, parent);
}

/**
 * Rounds a position to the nearest point of a grid.
 *
 * @param position - the position
 * @param snapGrid - the size of a cell, `[1, 1]` by default
 */
export function snapPosition(position: Readonly<XYPosition>, snapGrid?: Readonly<SnapGrid>): XYPosition {
  return snapPositionInto(emptyPoint(), position, snapGrid);
}

/** A rectangle as its top left and bottom right corners. */
export function rectToBox(rect: Readonly<Rect>): Box {
  return rectToBoxInto(emptyBox(), rect);
}

/** Two corners as a position and a size. */
export function boxToRect(box: Readonly<Box>): Rect {
  return boxToRectInto(emptyRect(), box);
}

/** The smallest box around two boxes. */
export function getBoundsOfBoxes(a: Readonly<Box>, b: Readonly<Box>): Box {
  return getBoundsOfBoxesInto(emptyBox(), a, b);
}

/** The smallest rectangle around two rectangles. */
export function getBoundsOfRects(a: Readonly<Rect>, b: Readonly<Rect>): Rect {
  return getBoundsOfRectsInto(emptyRect(), a, b);
}

/** The area two rectangles share, rounded up to a whole number as upstream does. */
export function getOverlappingArea(a: Readonly<Rect>, b: Readonly<Rect>): number {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return Math.ceil(width * height);
}

/**
 * The rectangle of a node: the absolute position of an internal node, or the position of a user
 * node after its origin.
 *
 * @param node - a node of either kind
 * @param nodeOrigin - the origin of a user node that has none of its own, `[0, 0]` by default
 */
export function nodeToRect(node: NodeBase | InternalNode<NodeBase>, nodeOrigin?: Readonly<NodeOrigin>): Rect {
  return nodeToRectInto(emptyRect(), node, nodeOrigin);
}

/**
 * The box of a node. See {@link nodeToRect}.
 *
 * @param node - a node of either kind
 * @param nodeOrigin - the origin of a user node that has none of its own, `[0, 0]` by default
 */
export function nodeToBox(node: NodeBase | InternalNode<NodeBase>, nodeOrigin?: Readonly<NodeOrigin>): Box {
  return nodeToBoxInto(emptyBox(), node, nodeOrigin);
}

/** The size of a node: measured, else explicit, else initial, else 0. Each side is read on its own. */
export function getNodeDimensions(node: SizedNode): Dimensions {
  return getNodeDimensionsInto({ width: 0, height: 0 }, node);
}

/** Whether a width and a height are known, from any of the sources {@link getNodeDimensions} reads. */
export function nodeHasDimensions(node: SizedNode): boolean {
  return (
    (node.measured?.width ?? node.width ?? node.initialWidth) !== undefined &&
    (node.measured?.height ?? node.height ?? node.initialHeight) !== undefined
  );
}

/**
 * The position of the top left corner of a node, relative to its parent.
 *
 * @param node - the node; its own origin wins
 * @param nodeOrigin - the origin of a node that has none, `[0, 0]` by default
 */
export function getNodePositionWithOrigin(node: NodeBase, nodeOrigin?: Readonly<NodeOrigin>): XYPosition {
  return getNodePositionWithOriginInto(emptyPoint(), node, nodeOrigin);
}

/**
 * The absolute position of a child whose position is relative to a parent. An unknown parent
 * leaves the position as it is.
 *
 * @param position - the position relative to the parent
 * @param dimensions - the size of the child, zero by default
 * @param parentId - the id of the parent
 * @param nodeLookup - the nodes by id
 * @param nodeOrigin - the origin used when the parent has none
 */
export function evaluateAbsolutePosition(
  position: Readonly<XYPosition>,
  dimensions: Readonly<Partial<Dimensions>> | undefined,
  parentId: string,
  nodeLookup: ReadonlyMap<string, InternalNode<NodeBase>>,
  nodeOrigin: Readonly<NodeOrigin>,
): XYPosition {
  return evaluateAbsolutePositionInto(emptyPoint(), position, dimensions, parentId, nodeLookup, nodeOrigin);
}

/**
 * Screen coordinates, relative to the flow container, to flow coordinates.
 *
 * @param point - the point on the screen
 * @param transform - the transform of the viewport
 * @param snapToGrid - whether to round the result to the grid, `false` by default
 * @param snapGrid - the size of a grid cell, `[1, 1]` by default
 */
export function pointToRendererPoint(
  point: Readonly<XYPosition>,
  transform: Readonly<Transform>,
  snapToGrid?: boolean,
  snapGrid?: Readonly<SnapGrid>,
): XYPosition {
  return pointToRendererPointInto(emptyPoint(), point, transform, snapToGrid, snapGrid);
}

/**
 * Flow coordinates to screen coordinates, relative to the flow container.
 *
 * @param point - the point in the flow
 * @param transform - the transform of the viewport
 */
export function rendererPointToPoint(point: Readonly<XYPosition>, transform: Readonly<Transform>): XYPosition {
  return rendererPointToPointInto(emptyPoint(), point, transform);
}

/** Whether a value has a finite position and a finite size. */
export function isRectObject(value: unknown): value is Rect {
  if (typeof value !== 'object' || value === null) return false;
  const rect: Partial<Record<keyof Rect, unknown>> = value;
  return isNumeric(rect.width) && isNumeric(rect.height) && isNumeric(rect.x) && isNumeric(rect.y);
}

/** Whether an extent is a pair of corners, and neither missing nor `'parent'`. */
export function isCoordinateExtent(extent?: CoordinateExtent | 'parent' | null): extent is CoordinateExtent {
  return extent !== undefined && extent !== null && extent !== 'parent';
}

/** Whether two sets hold the same values, in any order. */
export function areSetsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) {
    if (!b.has(value)) return false;
  }
  return true;
}
