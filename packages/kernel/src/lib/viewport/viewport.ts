import type {
  CoordinateExtent,
  Dimensions,
  FitViewOptions,
  InternalNode,
  ModifierKeys,
  Padding,
  Rect,
  Viewport,
  WheelSample,
  XYPosition,
} from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-025');

/** What a viewport may not leave. */
export type ViewportConstraints = Readonly<{
  size: Dimensions;
  minZoom: number;
  maxZoom: number;
  translateExtent: CoordinateExtent;
}>;

/** A viewport change as a function of time. */
export type ViewportTransition = Readonly<{ duration: number; at: (elapsed: number) => Viewport }>;

/** How a transition moves. */
export type ViewportTransitionOptions = Readonly<{
  size: Dimensions;
  duration?: number;
  ease?: (t: number) => number;
  interpolate?: 'smooth' | 'linear';
}>;

/** A viewport inside its constraints. */
export const constrain: (viewport: Viewport, constraints: ViewportConstraints) => Viewport = todo;
/** Moves the viewport by screen pixels. */
export const translateBy: (viewport: Viewport, delta: XYPosition, constraints: ViewportConstraints) => Viewport = todo;
/** Sets the zoom around a screen point, by default the centre. */
export const scaleTo: (
  viewport: Viewport,
  zoom: number,
  constraints: ViewportConstraints,
  point?: XYPosition,
) => Viewport = todo;
/** Multiplies the zoom around a screen point, by default the centre. */
export const scaleBy: (
  viewport: Viewport,
  factor: number,
  constraints: ViewportConstraints,
  point?: XYPosition,
) => Viewport = todo;
/** The viewport that shows a rectangle. */
export const getViewportForBounds: (
  bounds: Rect,
  width: number,
  height: number,
  minZoom?: number,
  maxZoom?: number,
  padding?: Padding,
) => Viewport = todo;
/** The viewport that shows the nodes the options select. */
export const fitViewport: (
  nodes: ReadonlyMap<string, InternalNode>,
  constraints: ViewportConstraints,
  options?: FitViewOptions,
) => Viewport = todo;
/** The viewport with a flow position in the centre. */
export const getViewportForCenter: (point: XYPosition, zoom: number, size: Dimensions) => Viewport = todo;
/** How fast to pan, in screen pixels per frame, for a pointer near the edge. */
export const calcAutoPan: (
  pointer: XYPosition,
  size: Dimensions,
  speed?: number,
  distance?: number,
) => [x: number, y: number] = todo;
/** Keeps only the axes a node blocked by its parent can still move along. */
export const constrainAutoPan: (velocity: XYPosition, node: InternalNode, parent: InternalNode) => XYPosition = todo;
/** The default cubic in-out easing. */
export const easeCubicInOut: (t: number) => number = todo;
/** A transition between two viewports. */
export const createViewportTransition: (
  from: Viewport,
  to: Viewport,
  options: ViewportTransitionOptions,
) => ViewportTransition = todo;
/** The wheel movement of a sample as a zoom exponent. */
export const wheelDelta: (
  sample: Pick<WheelSample, 'deltaY' | 'deltaMode'> & { modifiers: ModifierKeys },
  isMac: boolean,
) => number = todo;
