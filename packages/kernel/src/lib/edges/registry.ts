/* Edge types that are only a path: named functions from end points to SVG path data. */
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
export type EdgePathFn = (params: GetSmoothStepPathParams & GetBezierPathParams) => EdgePathResult;

/** The built-in path functions by edge type. */
export const edgePaths: Readonly<Record<'default' | 'straight' | 'step' | 'smoothstep' | 'simplebezier', EdgePathFn>> =
  {
    default: getBezierPath,
    straight: getStraightPath,
    step: (params) => getSmoothStepPath({ ...params, borderRadius: 0 }),
    smoothstep: getSmoothStepPath,
    simplebezier: getSimpleBezierPath,
  };
