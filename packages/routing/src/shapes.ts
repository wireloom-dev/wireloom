import { Position, type EdgeEndpoints, type Rect, type XYPosition } from '@wireloom/kernel';

/* The arithmetic of lines at right angles. Everything here is a function of its parameters. */

export type Point = Readonly<XYPosition>;

/** A rectangle by its sides. */
export interface Sides {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Which way an edge leaves a node by each side. */
export const OUTWARD: Readonly<Record<Position, Point>> = {
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
};

export const sourceOf = ({ sourceX, sourceY }: Readonly<EdgeEndpoints>): Point => ({ x: sourceX, y: sourceY });
export const targetOf = ({ targetX, targetY }: Readonly<EdgeEndpoints>): Point => ({ x: targetX, y: targetY });

/** The points between two ends together with the ends. */
export const lineThrough = <T extends Point>(ends: Readonly<EdgeEndpoints>, points: readonly T[]): (T | Point)[] => [
  sourceOf(ends),
  ...points,
  targetOf(ends),
];

/** The sides of a rectangle that is larger by `by` on each of them. */
export const sidesOf = ({ x, y, width, height }: Readonly<Rect>, by = 0): Sides => ({
  left: x - by,
  top: y - by,
  right: x + width + by,
  bottom: y + height + by,
});

/** The smallest rectangle around points, larger by `by` on each side. */
export function rectAround(points: readonly Point[], by = 0): Rect {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { x: left - by, y: top - by, width: right - left + 2 * by, height: bottom - top + 2 * by };
}

/** Whether a horizontal or vertical segment goes through the inside of a rectangle. Its border is outside. */
export const crosses = (a: Point, b: Point, { left, top, right, bottom }: Sides): boolean =>
  Math.min(a.x, b.x) < right && Math.max(a.x, b.x) > left && Math.min(a.y, b.y) < bottom && Math.max(a.y, b.y) > top;

/** Whether two flat objects or lists say the same. */
export function isSame<T extends object>(a: T, b: T): boolean {
  const keys = Object.keys(a) as (keyof T)[];
  return a === b || (keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]));
}

export const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

/** The corners between two ends, without the ends, the points that are there twice and the ones on a straight run. */
export function cornersOf(line: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of line) {
    const last = kept.at(-1);
    const before = kept.at(-2);
    if (last && samePoint(last, point)) continue;
    if (
      last &&
      before &&
      ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))
    ) {
      kept.pop();
    }
    kept.push(point);
  }
  return kept.slice(1, -1);
}

const step = (from: number, to: number): number => Math.sign(to - from);

/**
 * How often a line turns, or `undefined` when it goes back into the side it has left or comes in from behind.
 *
 * @param line - the points, `out` before and `into` after them
 * @param out - the direction in which the edge has left its source
 * @param into - the direction in which it goes into its target
 */
function bendsOf(line: readonly Point[], out: Point, into: Point): number | undefined {
  let bends = 0;
  let last = out;
  const turn = (next: Point): boolean => {
    if (next.x === -last.x && next.y === -last.y) return false;
    if (next.x !== last.x) bends += 1;
    last = next;
    return true;
  };
  for (const [index, point] of line.entries()) {
    const from = line[index - 1];
    if (!from || samePoint(from, point)) continue;
    if (!turn({ x: step(from.x, point.x), y: step(from.y, point.y) })) return undefined;
  }
  return turn(into) ? bends : undefined;
}

/** Two points the edge has to go through, each a little outside of its node. */
export interface Exits {
  readonly from: Point;
  readonly to: Point;
  /** The direction in which the edge leaves its source. */
  readonly out: Point;
  /** The direction in which it goes into its target. */
  readonly into: Point;
}

/**
 * The line with the fewest corners among the simple shapes, or `undefined` when a wall is in the way of each.
 *
 * @param exits - what to connect
 * @param walls - what not to cross
 * @param detour - tries the lines around both ends as well, this far out
 */
export function simplestLine(
  { from, to, out, into }: Exits,
  walls: readonly Sides[],
  detour?: number,
): Point[] | undefined {
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const across = (x: number): Point[] => [
    { x, y: from.y },
    { x, y: to.y },
  ];
  const along = (y: number): Point[] => [
    { x: from.x, y },
    { x: to.x, y },
  ];
  // Of two with as many corners the first one counts, and corners in the middle look best.
  const shapes = [across(middle.x), along(middle.y), across(to.x), along(to.y)];
  if (from.x === to.x || from.y === to.y) shapes.unshift([]);
  if (detour !== undefined) {
    shapes.push(across(Math.max(from.x, to.x) + detour), along(Math.max(from.y, to.y) + detour));
    shapes.push(across(Math.min(from.x, to.x) - detour), along(Math.min(from.y, to.y) - detour));
  }
  let best: Point[] | undefined;
  let fewest = Infinity;
  for (const shape of shapes) {
    const line = [from, ...shape, to];
    const bends = bendsOf(line, out, into) ?? Infinity;
    if (bends >= fewest) continue;
    const isFree = line.every((point, index) => {
      const before = line[index - 1];
      return !before || walls.every((wall) => !crosses(before, point, wall));
    });
    if (!isFree) continue;
    best = line;
    fewest = bends;
  }
  return best;
}

/** The points outside of the two nodes, `distance` away from their sides. */
export function exitsOf(
  ends: Readonly<EdgeEndpoints>,
  distance: number,
  source?: Readonly<Rect>,
  target?: Readonly<Rect>,
): Exits {
  const exit = (point: Point, { x, y }: Point, node: Readonly<Rect> | undefined): Point => {
    // As far as the node goes, which may be further than the handle.
    const { left, top, right, bottom } = sidesOf(node ?? { ...point, width: 0, height: 0 });
    const out = x + y > 0 ? Math.max : Math.min;
    return {
      x: x === 0 ? point.x : out(point.x, x > 0 ? right : left) + x * distance,
      y: y === 0 ? point.y : out(point.y, y > 0 ? bottom : top) + y * distance,
    };
  };
  const back = OUTWARD[ends.targetPosition];
  return {
    from: exit(sourceOf(ends), OUTWARD[ends.sourcePosition], source),
    to: exit(targetOf(ends), back, target),
    out: OUTWARD[ends.sourcePosition],
    into: { x: -back.x || 0, y: -back.y || 0 },
  };
}

/** How far an edge goes straight on when no router can help it. */
const PLAIN_STUB = 20;

/**
 * The corners of an edge as if nothing were in its way, apart from the nodes it joins where that is possible.
 *
 * @param ends - where the edge starts and ends
 * @param distance - how far it goes straight on out of and into its nodes
 * @param source - the node it starts at, when it is known
 * @param target - the node it ends at, when it is known
 */
export function plainCorners(
  ends: Readonly<EdgeEndpoints>,
  distance = PLAIN_STUB,
  source?: Readonly<Rect>,
  target?: Readonly<Rect>,
): Point[] {
  const exits = exitsOf(ends, distance, source, target);
  const walls = [source, target].flatMap((node) => (node ? [sidesOf(node)] : []));
  const reach = 2 * distance;
  const line = simplestLine(exits, walls, reach) ?? simplestLine(exits, [], reach) ?? [];
  return cornersOf(lineThrough(ends, line));
}

/**
 * The corners of an earlier way with other ends: the first and the last stretch follow them, at right angles.
 *
 * @param corners - the corners so far, without the ends
 * @param before - the ends they were made for
 * @param ends - the ends now
 * @returns the corners; a straight line has none to move and gets the ones of `plainCorners`
 */
export function followEnds(
  corners: readonly Point[],
  before: Readonly<EdgeEndpoints>,
  ends: Readonly<EdgeEndpoints>,
): readonly Point[] {
  if (corners.length === 0) return plainCorners(ends);
  return corners.map((corner, index) => {
    let { x, y } = corner;
    const follow = (was: Point, now: Point): void => {
      if (corner.y === was.y) y = now.y;
      else x = now.x;
    };
    if (index === 0) follow(sourceOf(before), sourceOf(ends));
    if (index === corners.length - 1) follow(targetOf(before), targetOf(ends));
    return { x, y };
  });
}
