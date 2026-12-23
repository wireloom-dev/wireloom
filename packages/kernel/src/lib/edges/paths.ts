/*
 * The straight and the bezier paths. Ported from xyflow
 * packages/system/src/utils/edges/bezier-edge.ts, straight-edge.ts and general.ts, and from
 * packages/react/src/components/Edges/SimpleBezierEdge.tsx at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 *
 * The strings are compared byte by byte with upstream's, so the order of the operations matters.
 */
import { defaults, Position } from '../model/index.js';
import { pathData } from './path-data.js';

/** The path as SVG path data, the centre of its label, and the distance from the source to that centre. */
export type EdgePathResult = [path: string, labelX: number, labelY: number, offsetX: number, offsetY: number];

/** The two end points of an edge. */
export type EdgeEndPoints = { sourceX: number; sourceY: number; targetX: number; targetY: number };

/** Parameters of {@link getStraightPath}. */
export type GetStraightPathParams = EdgeEndPoints;

/** Parameters of {@link getSimpleBezierPath}. */
export type GetSimpleBezierPathParams = EdgeEndPoints & {
  /** The side the edge leaves by, the bottom by default. */
  sourcePosition?: Position;
  /** The side the edge enters by, the top by default. */
  targetPosition?: Position;
};

/** Parameters of {@link getBezierPath}. */
export type GetBezierPathParams = GetSimpleBezierPathParams & {
  /** How far the curve swings out when it has to turn back, 0.25 by default. */
  curvature?: number;
};

/**
 * The centre between two end points. Labels of straight edges sit there.
 *
 * @returns `[x, y, offsetX, offsetY]`: the centre, and its distance from either end
 */
export function getEdgeCenter({
  sourceX,
  sourceY,
  targetX,
  targetY,
}: EdgeEndPoints): [centerX: number, centerY: number, offsetX: number, offsetY: number] {
  const offsetX = Math.abs(targetX - sourceX) / 2;
  const offsetY = Math.abs(targetY - sourceY) / 2;
  return [
    targetX < sourceX ? targetX + offsetX : targetX - offsetX,
    targetY < sourceY ? targetY + offsetY : targetY - offsetY,
    offsetX,
    offsetY,
  ];
}

/**
 * The point of a cubic bezier curve at the parameter 0.5. Labels of bezier edges sit there; it is
 * not the middle by length.
 *
 * @returns `[x, y, offsetX, offsetY]`: the point, and its distance from the source
 */
export function getBezierEdgeCenter({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourceControlX,
  sourceControlY,
  targetControlX,
  targetControlY,
}: EdgeEndPoints & {
  sourceControlX: number;
  sourceControlY: number;
  targetControlX: number;
  targetControlY: number;
}): [centerX: number, centerY: number, offsetX: number, offsetY: number] {
  const centerX = sourceX * 0.125 + sourceControlX * 0.375 + targetControlX * 0.375 + targetX * 0.125;
  const centerY = sourceY * 0.125 + sourceControlY * 0.375 + targetControlY * 0.375 + targetY * 0.125;
  return [centerX, centerY, Math.abs(centerX - sourceX), Math.abs(centerY - sourceY)];
}

/**
 * A straight path.
 *
 * @param params - the two end points
 * @returns the path, the position of the label and its offsets
 */
export function getStraightPath({ sourceX, sourceY, targetX, targetY }: GetStraightPathParams): EdgePathResult {
  return [
    pathData`M ${sourceX},${sourceY}L ${targetX},${targetY}`,
    ...getEdgeCenter({ sourceX, sourceY, targetX, targetY }),
  ];
}

const controlOffset = (distance: number, curvature: number): number =>
  distance >= 0 ? 0.5 * distance : curvature * 25 * Math.sqrt(-distance);

function curvedControl(
  side: Position,
  x: number,
  y: number,
  otherX: number,
  otherY: number,
  curvature: number,
): [x: number, y: number] {
  switch (side) {
    case Position.Left:
      return [x - controlOffset(x - otherX, curvature), y];
    case Position.Right:
      return [x + controlOffset(otherX - x, curvature), y];
    case Position.Top:
      return [x, y - controlOffset(y - otherY, curvature)];
    case Position.Bottom:
      return [x, y + controlOffset(otherY - y, curvature)];
  }
}

function simpleControl(side: Position, x: number, y: number, otherX: number, otherY: number): [x: number, y: number] {
  return side === Position.Left || side === Position.Right ? [0.5 * (x + otherX), y] : [x, 0.5 * (y + otherY)];
}

function cubicPath(
  { sourceX, sourceY, targetX, targetY }: EdgeEndPoints,
  [sourceControlX, sourceControlY]: [number, number],
  [targetControlX, targetControlY]: [number, number],
): EdgePathResult {
  return [
    pathData`M${sourceX},${sourceY} C${sourceControlX},${sourceControlY} ${targetControlX},${targetControlY} ${targetX},${targetY}`,
    ...getBezierEdgeCenter({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourceControlX,
      sourceControlY,
      targetControlX,
      targetControlY,
    }),
  ];
}

/**
 * A bezier path that leaves and enters at a right angle to the sides of the nodes.
 *
 * @param params - the end points, their sides and the curvature
 * @returns the path, the position of the label and its offsets
 * @example
 * ```ts
 * const [path, labelX, labelY] = getBezierPath({ sourceX: 0, sourceY: 20, targetX: 150, targetY: 100 });
 * ```
 */
export function getBezierPath(params: GetBezierPathParams): EdgePathResult {
  const {
    sourceX,
    sourceY,
    sourcePosition = Position.Bottom,
    targetX,
    targetY,
    targetPosition = Position.Top,
    curvature = defaults.bezierCurvature,
  } = params;
  return cubicPath(
    params,
    curvedControl(sourcePosition, sourceX, sourceY, targetX, targetY, curvature),
    curvedControl(targetPosition, targetX, targetY, sourceX, sourceY, curvature),
  );
}

/**
 * A bezier path whose control points lie halfway to the other end.
 *
 * @param params - the end points and their sides
 * @returns the path, the position of the label and its offsets
 */
export function getSimpleBezierPath(params: GetSimpleBezierPathParams): EdgePathResult {
  const {
    sourceX,
    sourceY,
    sourcePosition = Position.Bottom,
    targetX,
    targetY,
    targetPosition = Position.Top,
  } = params;
  return cubicPath(
    params,
    simpleControl(sourcePosition, sourceX, sourceY, targetX, targetY),
    simpleControl(targetPosition, targetX, targetY, sourceX, sourceY),
  );
}
