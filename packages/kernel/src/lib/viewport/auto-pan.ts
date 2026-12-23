/*
 * The speed of auto-pan. Ported from xyflow packages/system/src/utils/general.ts and
 * packages/system/src/xydrag/XYDrag.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { clamp } from '../geometry/index.js';
import { defaults, type CoordinateExtent, type Dimensions, type XYPosition } from '../model/index.js';

/** From -1 to 1 along one axis: 0 further than `distance` from both edges, 1 at the start of the axis. */
function velocity(position: number, side: number, distance: number): number {
  if (position < distance) return clamp(distance - position, 1, distance) / distance;
  const end = side - distance;
  return position > end ? -clamp(position - end, 1, distance) / distance : 0;
}

/**
 * How far to pan in one frame while the pointer is near the edge of the pane.
 *
 * @param pointer - the pointer, relative to the pane
 * @param size - the size of the pane
 * @param speed - the movement at the edge, in screen pixels per frame
 * @param distance - the distance from an edge at which panning starts, in screen pixels
 * @returns the movement of the viewport on each axis
 */
export function calcAutoPan(
  pointer: Readonly<XYPosition>,
  size: Readonly<Dimensions>,
  speed: number = defaults.autoPanSpeed,
  distance: number = defaults.autoPanDistance,
): [x: number, y: number] {
  return [velocity(pointer.x, size.width, distance) * speed, velocity(pointer.y, size.height, distance) * speed];
}

/**
 * Removes the movement along an axis on which no dragged node can still move inside its extent, so
 * that a child at the edge of its parent does not leave the pointer behind.
 *
 * @param movement - the movement of {@link calcAutoPan}
 * @param nodes - the dragged nodes, with the absolute extent each one is held in, if any
 */
export function constrainAutoPan(
  movement: readonly [x: number, y: number],
  nodes: Iterable<
    Readonly<{
      positionAbsolute: Readonly<XYPosition>;
      dimensions: Readonly<Dimensions>;
      extent?: CoordinateExtent | undefined;
    }>
  >,
): [x: number, y: number] {
  const [x, y] = movement;
  let canPanX = false;
  let canPanY = false;
  for (const { positionAbsolute, dimensions, extent } of nodes) {
    if (!extent) return [x, y];
    const [[left, top], [right, bottom]] = extent;
    // The content moves with the viewport, a dragged node against it.
    canPanX ||= x > 0 ? positionAbsolute.x > left : positionAbsolute.x < right - dimensions.width;
    canPanY ||= y > 0 ? positionAbsolute.y > top : positionAbsolute.y < bottom - dimensions.height;
    if (canPanX && canPanY) break;
  }
  return [canPanX ? x : 0, canPanY ? y : 0];
}
