/*
 * The path of right angles with rounded corners. Ported from xyflow
 * packages/system/src/utils/edges/smoothstep-edge.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 *
 * The strings are compared byte by byte with upstream's, so the order of the operations matters.
 */
import { defaults, Position, type XYPosition } from '../model/index.js';
import { pathData } from './path-data.js';
import { getEdgeCenter, type EdgeEndPoints, type EdgePathResult } from './paths.js';

/** Parameters of {@link getSmoothStepPath}. */
export type GetSmoothStepPathParams = EdgeEndPoints & {
  /** The side the edge leaves by, the bottom by default. */
  sourcePosition?: Position;
  /** The side the edge enters by, the top by default. */
  targetPosition?: Position;
  /** The radius of the corners, 5 by default. With 0 the path is a step path. */
  borderRadius?: number;
  /** Where the middle segment sits, when the two sides face opposite ways. */
  centerX?: number;
  /** Where the middle segment sits, when the two sides face opposite ways. */
  centerY?: number;
  /** How far the path runs straight on before its first and after its last corner, 20 by default. */
  offset?: number;
  /** Where the bend is between the two ends: 0 at the source, 1 at the target, 0.5 by default. */
  stepPosition?: number;
};

type Point = Readonly<XYPosition>;
type Route = { points: Point[]; labelX: number; labelY: number };

const directions: Readonly<Record<Position, Point>> = {
  [Position.Left]: { x: -1, y: 0 },
  [Position.Right]: { x: 1, y: 0 },
  [Position.Top]: { x: 0, y: -1 },
  [Position.Bottom]: { x: 0, y: 1 },
};

const along = (axis: 'x' | 'y', distance: number): Point =>
  axis === 'x' ? { x: distance, y: 0 } : { x: 0, y: distance };
const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const distance = (a: Point, b: Point): number => Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));

/** Whether `b` lies on the straight segment from `a` to `c`, its ends included. */
const isBetween = (a: Point, b: Point, c: Point): boolean =>
  (a.x === b.x && b.x === c.x && (b.y - a.y) * (c.y - b.y) >= 0) ||
  (a.y === b.y && b.y === c.y && (b.x - a.x) * (c.x - b.x) >= 0);

/** The corners of a path between two sides that face opposite ways: one straight segment in the middle. */
function routeOpposite(
  params: GetSmoothStepPathParams,
  from: Point,
  to: Point,
  axis: 'x' | 'y',
  facesTarget: boolean,
  stepPosition: number,
): Route {
  const middle = (start: number, end: number, primary: boolean): number =>
    primary ? start + (end - start) * stepPosition : (start + end) / 2;
  const labelX = params.centerX ?? middle(from.x, to.x, axis === 'x');
  const labelY = params.centerY ?? middle(from.y, to.y, axis === 'y');
  const verticalSegment = (axis === 'x') === facesTarget;
  const points = verticalSegment
    ? [
        { x: labelX, y: from.y },
        { x: labelX, y: to.y },
      ]
    : [
        { x: from.x, y: labelY },
        { x: to.x, y: labelY },
      ];
  return { points: [from, ...points, to], labelX, labelY };
}

/** The corners of a path between two equal or two adjacent sides: a single corner. */
function routeAroundCorner(
  source: Point,
  target: Point,
  from: Point,
  to: Point,
  sides: { source: Position; target: Position },
  axis: 'x' | 'y',
  facesTarget: boolean,
  offset: number,
): Route {
  const sourceDirection = directions[sides.source];
  const targetDirection = directions[sides.target];
  let start = from;
  let end = to;
  // Whether the corner takes its x from the source and its y from the target, or the other way round.
  let xFromSource = (axis === 'y') === facesTarget;

  if (sides.source === sides.target) {
    // Closer together than the offset, the straight runs of both ends would lie on each other. Shorten one.
    const gap = Math.abs(source[axis] - target[axis]);
    if (gap <= offset) {
      const shortened = Math.min(offset - 1, offset - gap);
      if (facesTarget) start = add(from, along(axis, (from[axis] > source[axis] ? -1 : 1) * shortened));
      else end = add(to, along(axis, (to[axis] > target[axis] ? -1 : 1) * shortened));
    }
  } else {
    const other = axis === 'x' ? 'y' : 'x';
    const sameDirection = sourceDirection[axis] === targetDirection[other];
    const outward = sourceDirection[axis] === 1;
    const beyond = from[other] > to[other];
    const before = from[other] < to[other];
    if (outward === sameDirection ? before : beyond) xFromSource = axis === 'x';
  }

  const corner = xFromSource ? { x: from.x, y: to.y } : { x: to.x, y: from.y };
  // The label goes on the longer segment.
  const xDistance = Math.max(Math.abs(start.x - corner.x), Math.abs(end.x - corner.x));
  const yDistance = Math.max(Math.abs(start.y - corner.y), Math.abs(end.y - corner.y));
  const horizontal = xDistance >= yDistance;
  return {
    points: [start, corner, end],
    labelX: horizontal ? (start.x + end.x) / 2 : corner.x,
    labelY: horizontal ? corner.y : (start.y + end.y) / 2,
  };
}

/** Without the points a straight run passes through: they would shorten the bend of the next corner. */
function withoutCollinear(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const before = kept.at(-2);
    const last = kept.at(-1);
    if (before && last && isBetween(before, last, point)) kept.pop();
    kept.push(point);
  }
  return kept;
}

function bend(a: Point, corner: Point, c: Point, radius: number): string {
  const size = Math.min(distance(a, corner) / 2, distance(corner, c) / 2, radius);
  const { x, y } = corner;
  if ((a.x === x && x === c.x) || (a.y === y && y === c.y)) return pathData`L${x} ${y}`;
  const right = a.x < c.x ? 1 : -1;
  const down = a.y < c.y ? 1 : -1;
  return a.y === y
    ? pathData`L ${x - size * right},${y}Q ${x},${y} ${x},${y + size * down}`
    : pathData`L ${x},${y - size * down}Q ${x},${y} ${x + size * right},${y}`;
}

/**
 * A path of horizontal and vertical segments with rounded corners. With a `borderRadius` of 0 it is
 * the path of a `step` edge.
 *
 * @param params - the end points, their sides, and the shape of the path
 * @returns the path, the position of the label and its offsets
 * @example
 * ```ts
 * const [path, labelX, labelY] = getSmoothStepPath({
 *   sourceX: 0,
 *   sourceY: 20,
 *   sourcePosition: Position.Right,
 *   targetX: 150,
 *   targetY: 100,
 *   targetPosition: Position.Left,
 * });
 * ```
 */
export function getSmoothStepPath(params: GetSmoothStepPathParams): EdgePathResult {
  const {
    sourceX,
    sourceY,
    sourcePosition = Position.Bottom,
    targetX,
    targetY,
    targetPosition = Position.Top,
    borderRadius = defaults.smoothStepBorderRadius,
    offset = defaults.smoothStepOffset,
    stepPosition = defaults.smoothStepStepPosition,
  } = params;
  const source = { x: sourceX, y: sourceY };
  const target = { x: targetX, y: targetY };
  const sourceDirection = directions[sourcePosition];
  const targetDirection = directions[targetPosition];
  // Where the straight runs out of the two handles end.
  const from = { x: sourceX + sourceDirection.x * offset, y: sourceY + sourceDirection.y * offset };
  const to = { x: targetX + targetDirection.x * offset, y: targetY + targetDirection.y * offset };

  const axis = sourceDirection.x === 0 ? 'y' : 'x';
  const facesTarget = sourceDirection[axis] === (from[axis] < to[axis] ? 1 : -1);
  const { points, labelX, labelY } =
    sourceDirection[axis] * targetDirection[axis] === -1
      ? routeOpposite(params, from, to, axis, facesTarget, stepPosition)
      : routeAroundCorner(
          source,
          target,
          from,
          to,
          { source: sourcePosition, target: targetPosition },
          axis,
          facesTarget,
          offset,
        );

  const corners = withoutCollinear([source, ...points, target]);
  const path = corners
    .map((corner, index) => {
      const before = corners[index - 1];
      const after = corners[index + 1];
      if (before && after) return bend(before, corner, after, borderRadius);
      return (before ? 'L' : 'M') + pathData`${corner.x} ${corner.y}`;
    })
    .join('');
  const [, , offsetX, offsetY] = getEdgeCenter({ sourceX, sourceY, targetX, targetY });
  return [path, labelX, labelY, offsetX, offsetY];
}
