import type { MarkerLook } from './appearance';

/** A point, and a direction as a unit vector. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

/**
 * Where a marker is, and where it looks to.
 *
 * @param look - the marker
 * @param curves - eight numbers for each cubic curve
 * @param first - the first curve of the edge
 * @param after - the curve behind its last one
 * @param atStart - which end of the edge; a marker at the start may look back
 */
export function placeMarker(
  look: MarkerLook,
  curves: Float32Array,
  first: number,
  after: number,
  atStart: boolean,
): Place {
  let at = (atStart ? first : after) * 8 - (atStart ? 0 : 2);
  const step = atStart ? 2 : -2;
  const x = curves[at] ?? 0;
  const y = curves[at + 1] ?? 0;
  // The direction a browser gives a line that is a point.
  let [dx, dy, length] = [1, 0, 0];
  if (look.angle !== undefined) {
    const angle = (look.angle * Math.PI) / 180;
    return { x, y, dx: Math.cos(angle), dy: Math.sin(angle) };
  }
  // A control point may be at the end itself. The next one has the direction then.
  for (at += step; length === 0 && at >= first * 8 && at < after * 8; at += step) {
    const toX = (curves[at] ?? 0) - x;
    const toY = (curves[at + 1] ?? 0) - y;
    length = Math.hypot(toX, toY);
    if (length > 0) [dx, dy] = [toX / length, toY / length];
  }
  // It was seen from the end, against the way of the line.
  const turn = length > 0 && (!atStart || look.reversed) ? -1 : 1;
  return { x, y, dx: dx * turn, dy: dy * turn };
}

/** Adds the outline of a marker to the current path. */
export function addMarker(context: CanvasRenderingContext2D, look: MarkerLook, at: Place, scale: number): void {
  look.points.forEach(({ x, y }, index) => {
    context[index > 0 ? 'lineTo' : 'moveTo'](
      at.x + scale * (x * at.dx - y * at.dy),
      at.y + scale * (x * at.dy + y * at.dx),
    );
  });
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
