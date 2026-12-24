/*
 * The geometry of a lasso and of a stroke. Pure functions on flow coordinates: nothing of Angular or of the DOM.
 */
import type { Rect, XYPosition } from '@wireloom/kernel';

/** The rectangle around points. A zero rectangle for none. */
export function boundsOf(points: readonly Readonly<XYPosition>[]): Rect {
  const [first] = points;
  if (!first) return { x: 0, y: 0, width: 0, height: 0 };
  let { x: left, y: top } = first;
  let right = left;
  let bottom = top;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Whether a point is inside a closed line, which goes from the last point back to the first: a ray from it crosses
 * the line an odd number of times. So a part a line goes around twice is outside.
 */
export function isInPolygon({ x, y }: Readonly<XYPosition>, polygon: readonly Readonly<XYPosition>[]): boolean {
  let odd = false;
  let a = polygon.at(-1);
  for (const b of polygon) {
    if (a && a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
    a = b;
  }
  return odd;
}

/** Whether a line segment goes through the inside of a rectangle. Running along its border is not. */
export function crossesRect(a: Readonly<XYPosition>, b: Readonly<XYPosition>, rect: Readonly<Rect>): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  // Liang and Barsky: what is left of the segment, as a range of its parameter, after each side has cut it.
  let from = 0;
  let to = 1;
  const sides = [
    [-dx, a.x - rect.x],
    [dx, rect.x + rect.width - a.x],
    [-dy, a.y - rect.y],
    [dy, rect.y + rect.height - a.y],
  ] as const;
  for (const [step, room] of sides) {
    if (step === 0) {
      if (room <= 0) return false;
    } else if (step < 0) from = Math.max(from, room / step);
    else to = Math.min(to, room / step);
  }
  return from < to;
}

/**
 * Whether a lasso takes a rectangle.
 *
 * @param rect - the rectangle of a node
 * @param polygon - the closed line
 * @param partially - whether an overlap is enough; otherwise the whole rectangle has to be inside
 */
export function isInLasso(rect: Readonly<Rect>, polygon: readonly Readonly<XYPosition>[], partially: boolean): boolean {
  if (polygon.length < 3) return false;
  const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  const inside = isInPolygon(center, polygon);
  // Most rectangles of a large flow are decided by their centre, without a look at a segment of a partial lasso.
  if (partially && inside) return true;
  if (!partially && !inside) return false;
  let a = polygon.at(-1);
  for (const b of polygon) {
    if (a && crossesRect(a, b, rect)) return partially;
    a = b;
  }
  return !partially;
}

/** The distance from a point to a line segment. */
export function distanceToSegment(
  point: Readonly<XYPosition>,
  a: Readonly<XYPosition>,
  b: Readonly<XYPosition>,
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

/**
 * Leaves out the points of a line that add nothing: each one is at most `tolerance` away from what is left.
 * The first and the last point stay. Ramer, Douglas and Peucker, without recursion.
 */
export function simplify(points: readonly Readonly<XYPosition>[], tolerance: number): Readonly<XYPosition>[] {
  const keep = new Set([0, points.length - 1]);
  const spans: [number, number][] = [[0, points.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [first, last] = span;
    const a = points[first];
    const b = points[last];
    if (!a || !b) continue;
    let farthest = first;
    let distance = tolerance;
    for (let index = first + 1; index < last; index++) {
      const point = points[index];
      const away = point ? distanceToSegment(point, a, b) : 0;
      if (away <= distance) continue;
      farthest = index;
      distance = away;
    }
    if (farthest === first) continue;
    keep.add(farthest);
    spans.push([first, farthest], [farthest, last]);
  }
  return points.filter((_, index) => keep.has(index));
}

/** A line through points as the `d` of an SVG path, closed or open. */
export function pathThrough(points: readonly Readonly<XYPosition>[], closed = false): string {
  const line = points.map(({ x, y }) => `${String(x)},${String(y)}`).join(' L');
  return line && `M${line}${closed ? ' Z' : ''}`;
}
