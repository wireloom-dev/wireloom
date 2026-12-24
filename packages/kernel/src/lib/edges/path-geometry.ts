/*
 * Measuring a path without a DOM. xyflow has no counterpart: it asks an SVG element.
 *
 * Read are the commands the built-in path functions write: one `M`, then `L`, `Q` and `C`, all with absolute
 * coordinates. A custom path function that keeps to them can be measured too.
 */
import { boxToRect, clamp } from '../geometry/index.js';
import type { Rect, XYPosition } from '../model/index.js';

type Point = Readonly<XYPosition>;
/** A straight segment has two points. A curve has four, because a quadratic curve is also a cubic one. */
type Line = readonly [Point, Point];
type Cubic = readonly [Point, Point, Point, Point];
type Segment = Line | Cubic;
/** Segments without an extent are left out, so a path that is a point has none. */
type Path = Readonly<{ start: Point; segments: readonly Segment[] }>;

const isLine = (segment: Segment): segment is Line => segment.length === 2;
const endOf = (segment: Segment): Point => (isLine(segment) ? segment[1] : segment[3]);
const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;
const difference = (a: Point, b: Point): Point => ({ x: b.x - a.x, y: b.y - a.y });
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

const TOKENS = /[a-df-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const POINTS_OF: Readonly<Record<string, number>> = { L: 1, Q: 2, C: 3 };

function parsePath(path: string): Path {
  const invalid = (): Error =>
    new Error(`Cannot measure the path "${path}": expected M, then L, Q or C, all absolute.`);
  const tokens = path.match(TOKENS) ?? [];
  let next = 0;
  const readPoint = (): Point => {
    const point = { x: Number(tokens[next]), y: Number(tokens[next + 1]) };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) throw invalid();
    next += 2;
    return point;
  };

  if (tokens[next++] !== 'M') throw invalid();
  const start = readPoint();
  const segments: Segment[] = [];
  let from = start;
  for (let command = tokens[next++]; command !== undefined; command = tokens[next++]) {
    const count = POINTS_OF[command];
    if (count === undefined) throw invalid();
    const first = readPoint();
    let segment: Segment = [from, first];
    if (count === 2) {
      const to = readPoint();
      segment = [from, mix(from, first, 2 / 3), mix(to, first, 2 / 3), to];
    } else if (count === 3) {
      segment = [from, first, readPoint(), readPoint()];
    }
    const origin = from;
    if (segment.some((point) => !samePoint(point, origin))) segments.push(segment);
    from = endOf(segment);
  }
  return { start, segments };
}

function pointAt(segment: Segment, t: number): Point {
  if (isLine(segment)) return mix(segment[0], segment[1], t);
  const [a, b, c, d] = segment;
  const u = 1 - t;
  const [wa, wb, wc, wd] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: wa * a.x + wb * b.x + wc * c.x + wd * d.x, y: wa * a.y + wb * b.y + wc * c.y + wd * d.y };
}

/** The unit vector along a segment. */
function tangentAt(segment: Segment, t: number): XYPosition {
  const { x, y } = isLine(segment) ? difference(segment[0], segment[1]) : directionAt(segment, t);
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
}

function directionAt([a, b, c, d]: Cubic, t: number): Point {
  const u = 1 - t;
  const [ab, bc, cd] = [difference(a, b), difference(b, c), difference(c, d)];
  const [wa, wb, wc] = [u * u, 2 * u * t, t * t];
  const derivative = { x: wa * ab.x + wb * bc.x + wc * cd.x, y: wa * ab.y + wb * bc.y + wc * cd.y };
  // The derivative vanishes at an end whose control point lies on it; the next control point has the direction.
  // One of the others is not 0, because a segment has an extent.
  const others = t < 0.5 ? [difference(a, c), difference(a, d), ab] : [difference(b, d), difference(a, d), cd];
  return others.reduce((found, next) => (found.x === 0 && found.y === 0 ? next : found), derivative);
}

/** The parameters inside a curve where one of its coordinates turns back. */
function turningPoints(a: number, b: number, c: number, d: number): number[] {
  // The derivative is a quadratic function. This form of its roots also holds when the leading term is 0;
  // a root that does not exist is NaN or infinite and does not pass the filter.
  const p = b - a - 2 * (c - b) + (d - c);
  const q = 2 * (c - b - (b - a));
  const r = b - a;
  const s = -(q + (q < 0 ? -1 : 1) * Math.sqrt(q * q - 4 * p * r)) / 2;
  return [s / p, r / s].filter((t) => t > 0 && t < 1);
}

/**
 * The smallest rectangle around a path. It is exact: control points that lie outside the curve do not
 * count, and neither does the width of the stroke.
 *
 * @param path - the path data one of the built-in path functions returned
 * @throws when the path has other commands than `M`, `L`, `Q` and `C`
 */
export function getPathBounds(path: string): Rect {
  const { start, segments } = parsePath(path);
  const box = { x: start.x, y: start.y, x2: start.x, y2: start.y };
  const include = ({ x, y }: Point): void => {
    box.x = Math.min(box.x, x);
    box.y = Math.min(box.y, y);
    box.x2 = Math.max(box.x2, x);
    box.y2 = Math.max(box.y2, y);
  };
  for (const segment of segments) {
    const end = endOf(segment);
    include(end);
    if (isLine(segment)) continue;
    const [a, b, c, d] = segment;
    // Only the coordinate that turns is taken from the curve, so a flat curve stays exactly flat.
    for (const t of turningPoints(a.x, b.x, c.x, d.x)) include({ x: pointAt(segment, t).x, y: end.y });
    for (const t of turningPoints(a.y, b.y, c.y, d.y)) include({ x: end.x, y: pointAt(segment, t).y });
  }
  return boxToRect(box);
}

/** Pieces a curve is cut into to measure its length and to find the part of it nearest to a point. */
const CURVE_PIECES = 64;
const piecesOf = (segment: Segment): number => (isLine(segment) ? 1 : CURVE_PIECES);

/**
 * The point at a fraction of the length of a path, and the direction of the path there. The length of
 * a curve is measured in 64 pieces, which puts the point within about a thousandth of that length.
 *
 * @param path - the path data one of the built-in path functions returned
 * @param fraction - 0 at the source, 1 at the target; values outside are clamped
 * @returns the point, and the tangent as a unit vector (the zero vector when the path is a point)
 * @throws when the path has other commands than `M`, `L`, `Q` and `C`
 * @example
 * ```ts
 * const { point, tangent } = getPointAtFraction(path, 0.5);
 * const angle = Math.atan2(tangent.y, tangent.x);
 * ```
 */
export function getPointAtFraction(path: string, fraction: number): { point: XYPosition; tangent: XYPosition } {
  const { start, segments } = parsePath(path);
  const pieces: { segment: Segment; from: number; count: number; startsAt: number; endsAt: number }[] = [];
  let total = 0;
  for (const segment of segments) {
    const count = piecesOf(segment);
    let previous = segment[0];
    for (let index = 0; index < count; index++) {
      const point = pointAt(segment, (index + 1) / count);
      const startsAt = total;
      total += Math.hypot(point.x - previous.x, point.y - previous.y);
      pieces.push({ segment, from: index, count, startsAt, endsAt: total });
      previous = point;
    }
  }
  const length = clamp(fraction) * total;
  const piece = pieces.find(({ endsAt }) => endsAt >= length);
  if (!piece) return { point: { ...start }, tangent: { x: 0, y: 0 } };
  const { segment, from, count, startsAt, endsAt } = piece;
  // A piece can be too short for its length to be told from 0.
  const t = (from + (endsAt > startsAt ? (length - startsAt) / (endsAt - startsAt) : 0)) / count;
  return { point: { ...pointAt(segment, t) }, tangent: tangentAt(segment, t) };
}

const squaredDistance = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** Halvings of the bracket around the nearest point; 48 take it below the precision of the squared distance. */
const REFINEMENTS = 48;

function nearestOnLine([a, b]: Line, position: Point): Point {
  const direction = difference(a, b);
  const along = (position.x - a.x) * direction.x + (position.y - a.y) * direction.y;
  const t = along / (direction.x ** 2 + direction.y ** 2);
  if (t >= 1) return b;
  // Not a number when the line is too short to be squared.
  return t > 0 ? mix(a, b, t) : a;
}

function nearestOnCurve(curve: Cubic, position: Point): Point {
  const distanceAt = (t: number): number => squaredDistance(pointAt(curve, t), position);
  const distances = Array.from({ length: CURVE_PIECES + 1 }, (_, index) => distanceAt(index / CURVE_PIECES));
  let nearest = curve[0];
  // Every sample that is nearer than its neighbours has a nearest point of its own around it.
  for (const [index, own] of distances.entries()) {
    if (own > (distances[index - 1] ?? Infinity) || own > (distances[index + 1] ?? Infinity)) continue;
    let low = Math.max(0, (index - 1) / CURVE_PIECES);
    let high = Math.min(1, (index + 1) / CURVE_PIECES);
    for (let step = 0; step < REFINEMENTS; step++) {
      const third = (high - low) / 3;
      if (distanceAt(low + third) <= distanceAt(high - third)) high -= third;
      else low += third;
    }
    const candidate = pointAt(curve, (low + high) / 2);
    if (squaredDistance(candidate, position) < squaredDistance(nearest, position)) nearest = candidate;
  }
  const end = curve[3];
  return squaredDistance(end, position) < squaredDistance(nearest, position) ? end : nearest;
}

/**
 * The point of a path nearest to a position, e.g. to hit-test an edge: the edge is hit when the
 * distance between the two is at most half its interaction width.
 *
 * @param path - the path data one of the built-in path functions returned
 * @param position - the position, in the coordinates of the path
 * @throws when the path has other commands than `M`, `L`, `Q` and `C`
 */
export function getNearestPointOnPath(path: string, position: Readonly<XYPosition>): XYPosition {
  const { start, segments } = parsePath(path);
  let nearest = start;
  for (const segment of segments) {
    const candidate = isLine(segment) ? nearestOnLine(segment, position) : nearestOnCurve(segment, position);
    if (squaredDistance(candidate, position) < squaredDistance(nearest, position)) nearest = candidate;
  }
  return { ...nearest };
}

/**
 * A path as the vertices of a polyline. No point of the path is further than `maxError` from it.
 * Straight segments get no vertices in between.
 *
 * @param path - the path data one of the built-in path functions returned
 * @param maxError - the largest distance allowed, in the coordinates of the path; at a zoom of 2 a
 * quarter of a pixel is 0.125
 * @returns the vertices, from the source to the target; a path that is a point has one
 * @throws RangeError when `maxError` is not above 0
 * @throws when the path has other commands than `M`, `L`, `Q` and `C`
 */
export function samplePath(path: string, maxError: number): XYPosition[] {
  if (!(maxError > 0)) throw new RangeError(`The error of a sampled path must be above 0, got ${String(maxError)}.`);
  const { start, segments } = parsePath(path);
  const vertices: XYPosition[] = [{ ...start }];
  for (const segment of segments) {
    const count = isLine(segment) ? 1 : piecesWithin(segment, maxError);
    for (let index = 1; index < count; index++) vertices.push({ ...pointAt(segment, index / count) });
    vertices.push({ ...endOf(segment) });
  }
  return vertices;
}

/**
 * A path as cubic curves, eight numbers each: start, two control points, end. A straight line is a curve
 * whose control points lie on it. The curves of an edge layer (`EdgeScene`) have this form.
 *
 * @param path - the path data one of the built-in path functions returned
 * @throws when the path has other commands than `M`, `L`, `Q` and `C`
 */
export function getPathCurves(path: string): number[] {
  return parsePath(path).segments.flatMap((segment) => {
    const [a, b, c, d] = isLine(segment)
      ? [segment[0], mix(segment[0], segment[1], 1 / 3), mix(segment[0], segment[1], 2 / 3), segment[1]]
      : segment;
    return [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y];
  });
}

/**
 * Wang's formula. The second derivative of a cubic curve is at most 6 times the largest second difference
 * of its control points, and a chord over a parameter step h is off by at most h² / 8 of that.
 */
function piecesWithin([a, b, c, d]: Cubic, maxError: number): number {
  const bendOf = (p: Point, q: Point, r: Point): number => Math.hypot(p.x - 2 * q.x + r.x, p.y - 2 * q.y + r.y);
  return Math.ceil(Math.sqrt((0.75 * Math.max(bendOf(a, b, c), bendOf(b, c, d))) / maxError));
}
