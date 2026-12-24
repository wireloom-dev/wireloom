import type { MarkerLook } from './appearance';

/** Where a line ends and the direction it has there, as a unit vector. */
interface LineEnd {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

/**
 * One end of an edge, from its curves.
 *
 * @param curves - eight numbers for each cubic curve
 * @param first - the first curve of the edge
 * @param after - the curve behind its last one
 * @param atStart - which end
 */
export function lineEnd(curves: Float32Array, first: number, after: number, atStart: boolean): LineEnd {
  const at = atStart ? first * 8 : after * 8 - 2;
  const step = atStart ? 2 : -2;
  const x = curves[at] ?? 0;
  const y = curves[at + 1] ?? 0;
  // A control point may be at the end itself. The next one has the direction then.
  for (let other = at + step; other >= first * 8 && other < after * 8; other += step) {
    const dx = ((curves[other] ?? 0) - x) * step;
    const dy = ((curves[other + 1] ?? 0) - y) * step;
    const length = Math.hypot(dx, dy);
    if (length > 0) return { x, y, dx: dx / length, dy: dy / length };
  }
  // As a browser does with a line that is a point.
  return { x, y, dx: 1, dy: 0 };
}

/**
 * Adds the outline of a marker to the current path.
 *
 * @param context - where
 * @param look - the marker
 * @param end - the end of the line
 * @param atStart - whether it is the start, where a marker may look back
 * @param lineWidth - the width of the line
 */
export function addMarker(
  context: CanvasRenderingContext2D,
  look: MarkerLook,
  end: LineEnd,
  atStart: boolean,
  lineWidth: number,
): void {
  const scale = markerScale(look, lineWidth);
  let { dx, dy } = end;
  if (look.angle !== undefined) {
    dx = Math.cos((look.angle * Math.PI) / 180);
    dy = Math.sin((look.angle * Math.PI) / 180);
  } else if (atStart && look.reversed) {
    dx = -dx;
    dy = -dy;
  }
  let started = false;
  for (const { x, y } of look.points) {
    const toX = end.x + scale * (x * dx - y * dy);
    const toY = end.y + scale * (x * dy + y * dx);
    if (started) context.lineTo(toX, toY);
    else context.moveTo(toX, toY);
    started = true;
  }
}

/** How much larger than its view box a marker is, in flow coordinates. */
export const markerScale = (look: MarkerLook, lineWidth: number): number =>
  look.scale * (look.scalesWithLine ? lineWidth : 1);

/** How far a marker reaches from the end of the line at most. */
export function markerReach(look: MarkerLook | undefined, lineWidth: number): number {
  if (!look) return 0;
  const furthest = Math.max(...look.points.map(({ x, y }) => Math.hypot(x, y)));
  return markerScale(look, lineWidth) * (furthest + look.strokeWidth);
}
