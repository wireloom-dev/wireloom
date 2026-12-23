/**
 * Upstream reference for viewport math, with the d3 pieces upstream builds on: the two transition
 * interpolations and the constraint that keeps a transform inside the translate extent.
 */
import type { CoordinateExtent, Viewport } from '@xyflow/system';
import { systemDependency, systemSource } from './load';

export {
  defaultFitViewPadding,
  fitViewport,
  getNodeToolbarTransform,
  getViewportForBounds,
  isLeftClickPan,
  panBy,
} from '@xyflow/system';

/** d3-zoom's transform: `applied = point * k + (x, y)`. */
export interface ZoomTransform {
  readonly x: number;
  readonly y: number;
  readonly k: number;
  scale(k: number): ZoomTransform;
  translate(x: number, y: number): ZoomTransform;
  apply(point: [number, number]): [number, number];
  invert(point: [number, number]): [number, number];
}

/** A view of d3's zoom interpolation: centre x, centre y and width of the visible area. */
export type ZoomView = [ux: number, uy: number, w: number];

type Constrain = (transform: ZoomTransform, extent: CoordinateExtent, translate: CoordinateExtent) => ZoomTransform;

const d3Zoom = await systemDependency<{ zoomIdentity: ZoomTransform; zoom: () => { constrain(): Constrain } }>(
  'd3-zoom',
);
const d3Interpolate = await systemDependency<{
  interpolate: <Value>(a: Value, b: Value) => (t: number) => Value;
  interpolateZoom: ((a: ZoomView, b: ZoomView) => ((t: number) => ZoomView) & { duration: number }) & {
    rho(rho: number): (a: ZoomView, b: ZoomView) => ((t: number) => ZoomView) & { duration: number };
  };
}>('d3-interpolate');
const panzoom = await systemSource<{
  transformToViewport: (transform: ZoomTransform) => Viewport;
  viewportToTransform: (viewport: Viewport) => ZoomTransform;
  isRightClickPan: (panOnDrag: boolean | number[], usedButton: number) => boolean;
}>('xypanzoom/utils.ts');

export const zoomIdentity = d3Zoom.zoomIdentity;
/** d3-zoom's default constraint, the one upstream leaves in place. */
export const constrain: Constrain = d3Zoom.zoom().constrain();
export const { interpolate, interpolateZoom } = d3Interpolate;
export const { transformToViewport, viewportToTransform, isRightClickPan } = panzoom;
