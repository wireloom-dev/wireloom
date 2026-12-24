/* Edge types that are only a path: named functions from end points to SVG path data. */
import type { Edge } from '../model/index.js';
import {
  getBezierPath,
  getSimpleBezierPath,
  getStraightPath,
  type EdgePathResult,
  type GetBezierPathParams,
} from './paths.js';
import { getSmoothStepPath, type GetSmoothStepPathParams } from './smooth-step.js';

/**
 * A path function, registered under the name an edge gives as its `type`. A custom one has the same
 * type as the built-in ones and may ignore the options it has no use for.
 *
 * Let it depend on its parameters alone. The library finds the edge under the pointer with the same function,
 * and asks again only when the edge or one of its two nodes changes. What else the line depends on, such as
 * nodes in its way, is written to `pathOptions.points` of the edge.
 *
 * @example
 * ```ts
 * const elbow: EdgePathFn = ({ sourceX, sourceY, targetX, targetY }) => [
 *   `M${sourceX},${sourceY} L${targetX},${sourceY} L${targetX},${targetY}`,
 *   targetX,
 *   sourceY,
 *   Math.abs(targetX - sourceX),
 *   0,
 * ];
 * ```
 */
export type EdgePathFn = (
  params: GetSmoothStepPathParams & GetBezierPathParams & Pick<NonNullable<Edge['pathOptions']>, 'points'>,
) => EdgePathResult;

/** The built-in path functions by edge type. */
export const edgePaths: Readonly<Record<'default' | 'straight' | 'step' | 'smoothstep' | 'simplebezier', EdgePathFn>> =
  {
    default: getBezierPath,
    straight: getStraightPath,
    step: (params) => getSmoothStepPath({ ...params, borderRadius: 0 }),
    smoothstep: getSmoothStepPath,
    simplebezier: getSimpleBezierPath,
  };
