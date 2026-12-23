/*
 * The arithmetic of geometry.ts, written into an object the caller supplies. Ported from xyflow
 * packages/system/src/utils/general.ts and graph.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 *
 * Every function reads all of its input before it writes, so the target may be the point, rectangle or box passed in.
 * They exist for code that runs per node per frame; everything else uses the allocating versions.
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
import { clamp } from './numbers.js';

/** The size fields of a node, in the order they are read: measured, explicit, initial. */
export type SizedNode = Readonly<{
  measured?: Readonly<{ width?: number | undefined; height?: number | undefined }>;
  width?: number | undefined;
  height?: number | undefined;
  initialWidth?: number | undefined;
  initialHeight?: number | undefined;
}>;

// Module constants, because a default written in a parameter list is a new array for every call.
const TOP_LEFT: Readonly<NodeOrigin> = [0, 0];
const UNIT_GRID: Readonly<SnapGrid> = [1, 1];

const widthOf = (node: SizedNode): number => node.measured?.width ?? node.width ?? node.initialWidth ?? 0;
const heightOf = (node: SizedNode): number => node.measured?.height ?? node.height ?? node.initialHeight ?? 0;

/**
 * {@link clampPosition} into a supplied object.
 *
 * @param target - receives the result; may be `position`
 * @returns `target`
 */
export function clampPositionInto<Target extends XYPosition>(
  target: Target,
  position: Readonly<XYPosition> | undefined,
  extent: CoordinateExtent,
  dimensions?: Readonly<Partial<Dimensions>>,
): Target {
  const x = clamp(position?.x ?? 0, extent[0][0], extent[1][0] - (dimensions?.width ?? 0));
  const y = clamp(position?.y ?? 0, extent[0][1], extent[1][1] - (dimensions?.height ?? 0));
  target.x = x;
  target.y = y;
  return target;
}

/**
 * {@link clampPositionToParent} into a supplied object.
 *
 * @param target - receives the result; may be `position`
 * @returns `target`
 */
export function clampPositionToParentInto<Target extends XYPosition, NodeType extends NodeBase>(
  target: Target,
  position: Readonly<XYPosition>,
  dimensions: Readonly<Dimensions>,
  parent: InternalNode<NodeType>,
): Target {
  const corner = parent.internals.positionAbsolute;
  const x = clamp(position.x, corner.x, corner.x + widthOf(parent) - dimensions.width);
  const y = clamp(position.y, corner.y, corner.y + heightOf(parent) - dimensions.height);
  target.x = x;
  target.y = y;
  return target;
}

/**
 * {@link snapPosition} into a supplied object.
 *
 * @param target - receives the result; may be `position`
 * @returns `target`
 */
export function snapPositionInto<Target extends XYPosition>(
  target: Target,
  position: Readonly<XYPosition>,
  snapGrid: Readonly<SnapGrid> = UNIT_GRID,
): Target {
  const x = snapGrid[0] * Math.round(position.x / snapGrid[0]);
  const y = snapGrid[1] * Math.round(position.y / snapGrid[1]);
  target.x = x;
  target.y = y;
  return target;
}

/**
 * {@link rectToBox} into a supplied object.
 *
 * @param target - receives the result
 * @returns `target`
 */
export function rectToBoxInto<Target extends Box>(target: Target, rect: Readonly<Rect>): Target {
  const { x, y, width, height } = rect;
  target.x = x;
  target.y = y;
  target.x2 = x + width;
  target.y2 = y + height;
  return target;
}

/**
 * {@link boxToRect} into a supplied object.
 *
 * @param target - receives the result
 * @returns `target`
 */
export function boxToRectInto<Target extends Rect>(target: Target, box: Readonly<Box>): Target {
  const { x, y, x2, y2 } = box;
  target.x = x;
  target.y = y;
  target.width = x2 - x;
  target.height = y2 - y;
  return target;
}

/**
 * {@link getBoundsOfBoxes} into a supplied object. Pass the first box as the target to grow it.
 *
 * @param target - receives the result; may be `a` or `b`
 * @returns `target`
 */
export function getBoundsOfBoxesInto<Target extends Box>(target: Target, a: Readonly<Box>, b: Readonly<Box>): Target {
  target.x = Math.min(a.x, b.x);
  target.y = Math.min(a.y, b.y);
  target.x2 = Math.max(a.x2, b.x2);
  target.y2 = Math.max(a.y2, b.y2);
  return target;
}

/**
 * {@link getBoundsOfRects} into a supplied object. Pass the first rectangle as the target to grow it.
 *
 * @param target - receives the result; may be `a` or `b`
 * @returns `target`
 */
export function getBoundsOfRectsInto<Target extends Rect>(
  target: Target,
  a: Readonly<Rect>,
  b: Readonly<Rect>,
): Target {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const x2 = Math.max(a.x + a.width, b.x + b.width);
  const y2 = Math.max(a.y + a.height, b.y + b.height);
  target.x = x;
  target.y = y;
  target.width = x2 - x;
  target.height = y2 - y;
  return target;
}

/**
 * {@link getNodeDimensions} into a supplied object.
 *
 * @param target - receives the result
 * @returns `target`
 */
export function getNodeDimensionsInto<Target extends Dimensions>(target: Target, node: SizedNode): Target {
  const width = widthOf(node);
  const height = heightOf(node);
  target.width = width;
  target.height = height;
  return target;
}

/**
 * {@link getNodePositionWithOrigin} into a supplied object.
 *
 * @param target - receives the result
 * @returns `target`
 */
export function getNodePositionWithOriginInto<Target extends XYPosition>(
  target: Target,
  node: NodeBase,
  nodeOrigin: Readonly<NodeOrigin> = TOP_LEFT,
): Target {
  const origin = node.origin ?? nodeOrigin;
  const x = node.position.x - widthOf(node) * origin[0];
  const y = node.position.y - heightOf(node) * origin[1];
  target.x = x;
  target.y = y;
  return target;
}

function nodeCornerInto(target: XYPosition, node: NodeBase | InternalNode<NodeBase>, nodeOrigin: Readonly<NodeOrigin>) {
  if ('internals' in node) {
    const { x, y } = node.internals.positionAbsolute;
    target.x = x;
    target.y = y;
  } else {
    getNodePositionWithOriginInto(target, node, nodeOrigin);
  }
}

/**
 * {@link nodeToRect} into a supplied object.
 *
 * @param target - receives the result
 * @returns `target`
 */
export function nodeToRectInto<Target extends Rect>(
  target: Target,
  node: NodeBase | InternalNode<NodeBase>,
  nodeOrigin: Readonly<NodeOrigin> = TOP_LEFT,
): Target {
  nodeCornerInto(target, node, nodeOrigin);
  target.width = widthOf(node);
  target.height = heightOf(node);
  return target;
}

/**
 * {@link nodeToBox} into a supplied object.
 *
 * @param target - receives the result
 * @returns `target`
 */
export function nodeToBoxInto<Target extends Box>(
  target: Target,
  node: NodeBase | InternalNode<NodeBase>,
  nodeOrigin: Readonly<NodeOrigin> = TOP_LEFT,
): Target {
  nodeCornerInto(target, node, nodeOrigin);
  target.x2 = target.x + widthOf(node);
  target.y2 = target.y + heightOf(node);
  return target;
}

/**
 * {@link evaluateAbsolutePosition} into a supplied object.
 *
 * @param target - receives the result; may be `position`
 * @returns `target`
 */
export function evaluateAbsolutePositionInto<Target extends XYPosition>(
  target: Target,
  position: Readonly<XYPosition>,
  dimensions: Readonly<Partial<Dimensions>> | undefined,
  parentId: string,
  nodeLookup: ReadonlyMap<string, InternalNode<NodeBase>>,
  nodeOrigin: Readonly<NodeOrigin>,
): Target {
  let { x, y } = position;
  const parent = nodeLookup.get(parentId);
  if (parent) {
    // Upstream uses the origin of the parent here, not the one of the child.
    const origin = parent.origin ?? nodeOrigin;
    x += parent.internals.positionAbsolute.x - (dimensions?.width ?? 0) * origin[0];
    y += parent.internals.positionAbsolute.y - (dimensions?.height ?? 0) * origin[1];
  }
  target.x = x;
  target.y = y;
  return target;
}

/**
 * {@link pointToRendererPoint} into a supplied object.
 *
 * @param target - receives the result; may be `point`
 * @returns `target`
 */
export function pointToRendererPointInto<Target extends XYPosition>(
  target: Target,
  point: Readonly<XYPosition>,
  transform: Readonly<Transform>,
  snapToGrid = false,
  snapGrid: Readonly<SnapGrid> = UNIT_GRID,
): Target {
  const x = (point.x - transform[0]) / transform[2];
  const y = (point.y - transform[1]) / transform[2];
  target.x = x;
  target.y = y;
  return snapToGrid ? snapPositionInto(target, target, snapGrid) : target;
}

/**
 * {@link rendererPointToPoint} into a supplied object.
 *
 * @param target - receives the result; may be `point`
 * @returns `target`
 */
export function rendererPointToPointInto<Target extends XYPosition>(
  target: Target,
  point: Readonly<XYPosition>,
  transform: Readonly<Transform>,
): Target {
  const x = point.x * transform[2] + transform[0];
  const y = point.y * transform[2] + transform[1];
  target.x = x;
  target.y = y;
  return target;
}
