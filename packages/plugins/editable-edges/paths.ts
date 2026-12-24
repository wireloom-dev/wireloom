import { Position, getPointAtFraction, type EdgePathFn, type EdgePathResult, type XYPosition } from '@wireloom/kernel';

type Point = Readonly<XYPosition>;
type Params = Parameters<EdgePathFn>[0];

const toText = ({ x, y }: Point): string => `${String(x)},${String(y)}`;
const curve = (first: Point, second: Point, to: Point): string => `C${toText(first)} ${toText(second)} ${toText(to)}`;
const difference = (from: Point, to: Point): Point => ({ x: to.x - from.x, y: to.y - from.y });
const moved = (from: Point, { x, y }: Point, length: number): Point => ({
  x: from.x + x * length,
  y: from.y + y * length,
});

/** What the line goes through, from end to end. A saved point that is no point is left out, or nothing could be drawn. */
const knotsOf = ({ sourceX, sourceY, targetX, targetY, points = [] }: Params): readonly [Point, ...Point[]] => [
  { x: sourceX, y: sourceY },
  ...points.filter(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)),
  { x: targetX, y: targetY },
];

/** Draws one piece after the other. The label is in the middle of the line. */
function through(
  knots: readonly [Point, ...Point[]],
  piece: (from: Point, to: Point, index: number) => string,
): EdgePathResult {
  const [start, ...others] = knots;
  const pieces = others.map((to, index) => piece(knots[index] ?? start, to, index));
  const path = [`M${toText(start)}`, ...pieces].join(' ');
  const { x, y } = getPointAtFraction(path, 0.5).point;
  return [path, x, y, Math.abs(x - start.x), Math.abs(y - start.y)];
}

/**
 * Straight lines from control point to control point.
 *
 * @param params - the end points of the edge, and its `pathOptions` with the control points
 */
export const linearPath: EdgePathFn = (params) => through(knotsOf(params), (_, to) => `L${toText(to)}`);

/**
 * The control point of a curve that leaves `at` for `to`, for the centripetal form of the spline. That one makes no
 * loop and no cusp, however close two points are.
 */
function catmullRomControl(before: Point, at: Point, to: Point): Point {
  const a = Math.sqrt(Math.hypot(at.x - before.x, at.y - before.y));
  const b = Math.sqrt(Math.hypot(to.x - at.x, to.y - at.y));
  if (a === 0) return at;
  const mix = (previous: number, own: number, next: number): number =>
    (a * a * next - b * b * previous + (2 * a * a + 3 * a * b + b * b) * own) / (3 * a * (a + b));
  return { x: mix(before.x, at.x, to.x), y: mix(before.y, at.y, to.y) };
}

/**
 * A smooth curve through the control points, a centripetal Catmull-Rom spline. It stays close to the straight lines
 * between them, and without a control point it is one.
 *
 * @param params - the end points of the edge, and its `pathOptions` with the control points
 */
export const catmullRomPath: EdgePathFn = (params) => {
  const knots = knotsOf(params);
  return through(knots, (from, to, index) =>
    curve(
      catmullRomControl(knots[index - 1] ?? from, from, to),
      catmullRomControl(knots[index + 2] ?? to, to, from),
      to,
    ),
  );
};

const outward: Readonly<Record<Position, Point>> = {
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
};

/** The control point at an end, by the rule of the built-in bezier edge: the edge leaves the node straight. */
function leaving(end: Point, side: Position, to: Point, curvature: number): Point {
  const direction = outward[side];
  const { x, y } = difference(end, to);
  const along = x * direction.x + y * direction.y;
  return moved(end, direction, along >= 0 ? along / 2 : curvature * 25 * Math.sqrt(-along));
}

/** The control point beside a point of the line, which runs parallel to its two neighbours there. */
function passing(before: Point, at: Point, to: Point): Point {
  const { x, y } = difference(before, to);
  const length = Math.hypot(x, y);
  if (length === 0) return at;
  return moved(at, { x: x / length, y: y / length }, Math.hypot(to.x - at.x, to.y - at.y) / 3);
}

/**
 * Bezier curves through the control points, which leave and enter the nodes as the built-in bezier edge does, with
 * the same `curvature`. Without a control point it is that edge.
 *
 * @param params - the end points of the edge, and its `pathOptions` with the control points
 */
export const bezierPath: EdgePathFn = (params) => {
  const { sourcePosition = Position.Bottom, targetPosition = Position.Top, curvature = 0.25 } = params;
  const knots = knotsOf(params);
  return through(knots, (from, to, index) => {
    const before = knots[index - 1];
    const after = knots[index + 2];
    return curve(
      before ? passing(before, from, to) : leaving(from, sourcePosition, to, curvature),
      after ? passing(after, to, from) : leaving(to, targetPosition, from, curvature),
      to,
    );
  });
};

/**
 * The edge types `wlEditableEdges` brings: `editable-linear`, `editable-catmull-rom` and `editable-bezier`. The
 * directive registers them. Register them yourself, with `withEdgePaths()`, for a flow that only shows such edges.
 *
 * @example
 * ```ts
 * providers: [provideWireloom(withEdgePaths(editableEdgePaths))]
 * ```
 */
export const editableEdgePaths: Readonly<
  Record<'editable-linear' | 'editable-catmull-rom' | 'editable-bezier', EdgePathFn>
> = {
  'editable-linear': linearPath,
  'editable-catmull-rom': catmullRomPath,
  'editable-bezier': bezierPath,
};
