import { Position, defaults, getEdgeCenter, type EdgePathFn, type XYPosition } from '@wireloom/kernel';
import type { RoutePoint } from './bridges';
import { lineThrough, plainCorners, type Point } from './shapes';

/** How far up the control points of a bridge are, as a share of its radius, so that it is as high as that. */
const ARCH = 4 / 3;

const text = (value: number): string => String(Math.round(value * 100) / 100);
const at = (x: number, y: number): string => `${text(x)},${text(y)}`;
const distance = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Half the way along a line. */
function middleOf(line: readonly Point[]): XYPosition {
  const lengths = line.map((point, index) => distance(line[index - 1] ?? point, point));
  let rest = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (const [index, to] of line.entries()) {
    const length = lengths[index] ?? 0;
    const from = line[index - 1] ?? to;
    if (length > 0 && rest <= length) {
      return { x: from.x + ((to.x - from.x) * rest) / length, y: from.y + ((to.y - from.y) * rest) / length };
    }
    rest -= length;
  }
  return { ...(line[0] ?? { x: 0, y: 0 }) };
}

/**
 * Draws an edge through `pathOptions.points`, with round corners and with the bridges a point asks for. An edge
 * without points, which no router has seen, gets a line at right angles.
 *
 * `withEdgeRouting()` registers it for the types it is given. Register it yourself for edges whose points come from
 * somewhere else.
 *
 * @param params - the two ends and the path options of the edge; `borderRadius` is the radius of the corners
 * @returns the path, the place of the label half way along the line, and its distance from the source
 */
export const routedEdgePath: EdgePathFn = (params) => {
  const { sourceX, sourceY, targetX, targetY, borderRadius = defaults.smoothStepBorderRadius } = params;
  const {
    sourcePosition = Position.Bottom,
    targetPosition = Position.Top,
    offset = defaults.smoothStepOffset,
  } = params;
  const ends = { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition };
  const points: readonly RoutePoint[] = params.points ?? plainCorners(ends, offset);
  const line: readonly RoutePoint[] = lineThrough(ends, points);

  let path = `M${at(sourceX, sourceY)}`;
  for (const [index, point] of line.entries()) {
    const before = line[index - 1];
    const after = line[index + 1];
    if (!before) continue;
    const { x, y } = point;
    if (!after) {
      path += `L${at(x, y)}`;
      continue;
    }
    // Two corners or bridges share the stretch between them.
    const space = Math.min(distance(before, point), distance(point, after)) / 2;
    const radius = Math.min(point.bridge ?? borderRadius, space);
    const from = { x: x + Math.sign(before.x - x) * radius, y: y + Math.sign(before.y - y) * radius };
    const to = { x: x + Math.sign(after.x - x) * radius, y: y + Math.sign(after.y - y) * radius };
    if (point.bridge !== undefined && before.y === y && after.y === y) {
      const top = y - radius * ARCH;
      path += `L${at(from.x, y)}C${at(from.x, top)} ${at(to.x, top)} ${at(to.x, y)}`;
    } else if ((before.x === x && after.y === y) || (before.y === y && after.x === x)) {
      path += `L${at(from.x, from.y)}Q${at(x, y)} ${at(to.x, to.y)}`;
    } else {
      path += `L${at(x, y)}`;
    }
  }
  const { x: labelX, y: labelY } = middleOf(line);
  const [, , offsetX, offsetY] = getEdgeCenter({ sourceX, sourceY, targetX, targetY });
  return [path, labelX, labelY, offsetX, offsetY];
};
