/*
 * The arithmetic of a resize. Ported from xyflow packages/system/src/xyresizer/utils.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0. Upstream writes every rule out for both axes; here each is
 * written once.
 */
import type { ControlPosition, CoordinateExtent, NodeOrigin, Rect, XYPosition } from '../../model/index.js';

/** Which sides of a node a control moves. */
export type ControlDirection = Readonly<{
  isHorizontal: boolean;
  isVertical: boolean;
  /** Whether it moves the left side, and with it the position. */
  affectsX: boolean;
  /** Whether it moves the top side, and with it the position. */
  affectsY: boolean;
}>;

/** The node and the pointer when the resize began. The position is the one of the origin of the node. */
export type ResizeStart = Readonly<Rect & { pointerX: number; pointerY: number; aspectRatio: number }>;

/** The smallest and the largest size a resize may give a node. */
export type ResizeLimits = Readonly<{ minWidth: number; minHeight: number; maxWidth: number; maxHeight: number }>;

/** The two ends of an extent along one axis. */
type Range = readonly [number, number];

/** A resize along one axis. */
type Axis = Readonly<{
  /** The position when the resize began. */
  start: number;
  /** From the position to the left or top side. */
  offset: number;
  /** How far the control was moved. */
  distance: number;
  /** The size with nothing to stop it. */
  newSize: number;
  /** Whether the control is on the left or top side. */
  affects: boolean;
  min: number;
  max: number;
  extent: Range | undefined;
  childExtent: Range | undefined;
}>;

/** The sides a control moves. */
export function getControlDirection(control: ControlPosition): ControlDirection {
  const affectsX = control.includes('left');
  const affectsY = control.includes('top');
  return {
    isHorizontal: affectsX || control.includes('right'),
    isVertical: affectsY || control.includes('bottom'),
    affectsX,
    affectsY,
  };
}

/**
 * The way the moved side of each axis went: 1 to the right or down, -1 to the left or up, 0 for an axis
 * whose size is the same.
 */
export function getResizeDirection(
  size: Readonly<{ width: number; height: number }>,
  previous: Readonly<{ width: number; height: number }>,
  { affectsX, affectsY }: ControlDirection,
): [number, number] {
  const along = (delta: number, affects: boolean): number => (delta === 0 ? 0 : delta > 0 === affects ? -1 : 1);
  return [along(size.width - previous.width, affectsX), along(size.height - previous.height, affectsY)];
}

const below = (value: number, bound: number): number => Math.max(0, bound - value);
const above = (value: number, bound: number): number => Math.max(0, value - bound);
const outside = (size: number, min: number, max: number): number => Math.max(0, min - size, size - max);

/** How much of the distance the limits along the axis itself take back. */
function getClamp({ start, offset, distance, newSize, affects, min, max, extent, childExtent }: Axis): number {
  let clamp = outside(newSize, min, max);
  if (extent) {
    if (affects && distance < 0) clamp = Math.max(clamp, below(start + distance + offset, extent[0]));
    if (!affects && distance > 0) clamp = Math.max(clamp, above(start + newSize + offset, extent[1]));
  }
  // The extent of the children is relative to the position, like `start`, so it needs no offset.
  if (childExtent) {
    if (affects && distance > 0) clamp = Math.max(clamp, above(start + distance, childExtent[0]));
    if (!affects && distance < 0) clamp = Math.max(clamp, below(start + newSize, childExtent[1]));
  }
  return clamp;
}

/** How the other axis follows an axis that keeps the aspect ratio. */
type Ratio = Readonly<{
  toOther: (length: number) => number;
  fromOther: (length: number) => number;
  /**
   * The side of the other axis that is `length` away from its near side at the start. A sum in the order
   * upstream adds it up: frames are compared with `===`, so even the rounding has to be the same.
   */
  place: (length: number) => number;
}>;

/** How much the limits of the other axis take back when that one follows to keep the aspect ratio. */
function getRatioClamp(axis: Axis, other: Axis, isDiagonal: boolean, { toOther, fromOther, place }: Ratio): number {
  const { start, min, max, extent, childExtent } = other;
  const size = toOther(axis.newSize);
  let clamp = outside(size, min, max);
  // Which side of the other axis moves. A line control on the left or the top moves both near sides.
  if (!other.affects && (!axis.affects || isDiagonal)) {
    if (extent) clamp = Math.max(clamp, above(place(size), extent[1]));
    if (childExtent) clamp = Math.max(clamp, below(start + size, childExtent[1]));
  } else {
    const distance = toOther(axis.affects ? axis.distance : -axis.distance);
    if (extent) clamp = Math.max(clamp, below(place(distance), extent[0]));
    if (childExtent) clamp = Math.max(clamp, above(start + distance, childExtent[0]));
  }
  return fromOther(clamp);
}

/**
 * The rectangle of a node after its control was moved, inside every limit. The limit that takes back
 * the most decides, so the aspect ratio holds also when several apply.
 *
 * @param input.start - the node and the pointer when the resize began
 * @param input.direction - the sides the control moves
 * @param input.pointer - where the pointer is now, snapped to the grid if there is one
 * @param input.limits - the smallest and the largest size
 * @param input.keepAspectRatio - whether width and height keep the ratio of the start
 * @param input.nodeOrigin - the origin of the node
 * @param input.extent - the area the node must stay in, relative to its parent
 * @param input.childExtent - the area the node must keep covering, measured from its position
 * @param input.isExact - whether the pointer may move a side by a part of a flow unit
 */
export function getDimensionsAfterResize(
  input: Readonly<{
    start: ResizeStart;
    direction: ControlDirection;
    pointer: Readonly<XYPosition>;
    limits: ResizeLimits;
    keepAspectRatio: boolean;
    nodeOrigin: Readonly<NodeOrigin>;
    extent?: CoordinateExtent | undefined;
    childExtent?: CoordinateExtent | undefined;
    isExact?: boolean | undefined;
  }>,
): Rect {
  const { start, direction, pointer, limits, keepAspectRatio, nodeOrigin, extent, childExtent, isExact } = input;
  const { isHorizontal, isVertical } = direction;
  const { aspectRatio } = start;
  const isDiagonal = isHorizontal && isVertical;
  let { affectsX, affectsY } = direction;
  const whole = isExact ? Number : Math.floor;
  let distX = isHorizontal ? whole(pointer.x - start.pointerX) : 0;
  let distY = isVertical ? whole(pointer.y - start.pointerY) : 0;

  const x: Axis = {
    start: start.x,
    offset: -nodeOrigin[0] * start.width,
    distance: distX,
    newSize: start.width + (affectsX ? -distX : distX),
    affects: affectsX,
    min: limits.minWidth,
    max: limits.maxWidth,
    extent: extent && [extent[0][0], extent[1][0]],
    childExtent: childExtent && [childExtent[0][0], childExtent[1][0]],
  };
  const y: Axis = {
    start: start.y,
    offset: -nodeOrigin[1] * start.height,
    distance: distY,
    newSize: start.height + (affectsY ? -distY : distY),
    affects: affectsY,
    min: limits.minHeight,
    max: limits.maxHeight,
    extent: extent && [extent[0][1], extent[1][1]],
    childExtent: childExtent && [childExtent[0][1], childExtent[1][1]],
  };

  const toHeight = (width: number): number => width / aspectRatio;
  const toWidth = (height: number): number => height * aspectRatio;
  const byWidth: Ratio = { toOther: toHeight, fromOther: toWidth, place: (length) => y.start + y.offset + length };
  const byHeight: Ratio = { toOther: toWidth, fromOther: toHeight, place: (length) => x.start + length + x.offset };
  let clampX = getClamp(x);
  let clampY = getClamp(y);
  if (keepAspectRatio && isHorizontal) clampX = Math.max(clampX, getRatioClamp(x, y, isDiagonal, byWidth));
  if (keepAspectRatio && isVertical) clampY = Math.max(clampY, getRatioClamp(y, x, isDiagonal, byHeight));
  distX += distX < 0 ? clampX : -clampX;
  distY += distY < 0 ? clampY : -clampY;

  if (keepAspectRatio) {
    // A corner between two opposite sides, top right or bottom left, moves in opposite directions.
    const sign = affectsX === affectsY ? 1 : -1;
    if (isDiagonal) {
      if (x.newSize > toWidth(y.newSize)) distY = toHeight(sign * distX);
      else distX = toWidth(sign * distY);
    } else if (isHorizontal) {
      distY = toHeight(distX);
      affectsY = affectsX;
    } else {
      distX = toWidth(distY);
      affectsX = affectsY;
    }
  }
  return {
    x: nodeOrigin[0] * distX * (affectsX ? -1 : 1) + (affectsX ? start.x + distX : start.x),
    y: nodeOrigin[1] * distY * (affectsY ? -1 : 1) + (affectsY ? start.y + distY : start.y),
    width: start.width + (affectsX ? -distX : distX),
    height: start.height + (affectsY ? -distY : distY),
  };
}
