import {
  getNearestPointOnPath,
  getPathCurves,
  getPointAtFraction,
  type EdgeEndpoints,
  type XYPosition,
} from '@wireloom/kernel';

type Point = Readonly<XYPosition>;
/** The control points of an edge, from the source to the target. */
export type Points = readonly Point[];
/** Where an edge starts and ends. */
export type EdgeEnds = Pick<EdgeEndpoints, 'sourceX' | 'sourceY' | 'targetX' | 'targetY'>;

const same = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
/** No more digits than a screen can show at any zoom: these places are saved. */
const tidy = ({ x, y }: Point): Point => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
const sourceOf = ({ sourceX: x, sourceY: y }: EdgeEnds): Point => ({ x, y });
const targetOf = ({ targetX: x, targetY: y }: EdgeEnds): Point => ({ x, y });

/**
 * Where the control points of an edge go when its ends move: each one keeps its offset from the end that is nearer to
 * it, as the crow flies, and from the source when both are as near. So the points move along when both ends move
 * together. `wlEditableEdges` does this for what goes through the flow; call it where you move nodes or reconnect an
 * edge in your own arrays.
 *
 * @param points - the control points
 * @param before - the ends the points belong to
 * @param after - the ends the edge has from now on
 * @returns the points in the same order, `points` itself when no end has moved
 *
 * @example
 * ```ts
 * const points = carryPoints(edge.pathOptions.points, before, after);
 * ```
 */
export function carryPoints(
  points: readonly Readonly<XYPosition>[],
  before: EdgeEnds,
  after: EdgeEnds,
): readonly Readonly<XYPosition>[] {
  const [source, target] = [sourceOf(before), targetOf(before)];
  const [newSource, newTarget] = [sourceOf(after), targetOf(after)];
  if (points.length === 0 || (same(source, newSource) && same(target, newTarget))) return points;
  return points.map((point) => {
    const [from, to] = distance(point, source) <= distance(point, target) ? [source, newSource] : [target, newTarget];
    return { x: point.x + to.x - from.x, y: point.y + to.y - from.y };
  });
}

/** The points with one more, which gets the index. */
export const insertPoint = (points: Points, index: number, point: Point): Points => [
  ...points.slice(0, index),
  point,
  ...points.slice(index),
];

/** The points with one at another place. */
export const movePoint = (points: Points, index: number, point: Point): Points =>
  points.map((other, at) => (at === index ? point : other));

/** The points without one. */
export const removePoint = (points: Points, index: number): Points => points.filter((_, at) => at !== index);

const pathOf = (from: Point, curves: readonly number[][]): string =>
  [`M${[from.x, from.y].join(' ')}`, ...curves.map(([, , ...rest]) => `C${rest.join(' ')}`)].join(' ');

/**
 * The line of an edge cut at its control points: one path before each of them, and one to the target. A piece without
 * an extent is a path that is only a point.
 *
 * @param path - what the path function has drawn
 * @param ends - where the edge starts and ends
 * @param points - the control points
 */
export function piecesOf(path: string, ends: EdgeEnds, points: Points): readonly string[] {
  const knots = [...points, targetOf(ends)];
  const pieces = knots.map((): number[][] => []);
  let at = sourceOf(ends);
  let piece = 0;
  for (const curve of curvesOf(path)) {
    // Two control points at one place have no curve between them.
    while (piece < points.length && same(knots[piece] ?? at, at)) piece++;
    pieces[piece]?.push(curve);
    at = { x: curve[6] ?? at.x, y: curve[7] ?? at.y };
  }
  return pieces.map((curves, index) => pathOf(knots[index - 1] ?? sourceOf(ends), curves));
}

/** The curves of a path, none for one the kernel cannot read, which a path function of the application may write. */
function curvesOf(path: string): number[][] {
  try {
    const numbers = getPathCurves(path);
    return Array.from({ length: numbers.length / 8 }, (_, index) => numbers.slice(index * 8, index * 8 + 8));
  } catch {
    return [];
  }
}

/** The middle of a piece, by its length. */
export const middleOf = (piece: string): Point => tidy(getPointAtFraction(piece, 0.5).point);

/** The place on the line that is nearest to a point, and the index a control point there gets. */
export function nearestOn(pieces: readonly string[], point: Point): { readonly index: number; readonly at: Point } {
  return pieces
    .map((piece, index) => ({ index, at: tidy(getNearestPointOnPath(piece, point)) }))
    .reduce((best, next) => (distance(next.at, point) < distance(best.at, point) ? next : best));
}

/** The index a control point gets that nobody has given a place: in the middle of the largest gap. */
export function widestGap(ends: EdgeEnds, points: Points): number {
  const knots = [sourceOf(ends), ...points, targetOf(ends)];
  const gaps = knots.slice(1).map((knot, index) => distance(knot, knots[index] ?? knot));
  return gaps.indexOf(Math.max(...gaps));
}
