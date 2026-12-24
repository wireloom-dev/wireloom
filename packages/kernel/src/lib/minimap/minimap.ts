import type { CoordinateExtent, Dimensions, Rect, Viewport, WheelSample, XYPosition } from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-203');

/** What a minimap of a given size shows. */
export type MiniMapView = Readonly<{
  /** The part of the flow the minimap covers, in flow coordinates. */
  viewBox: Readonly<Rect>;
  /** The visible part of the flow, in flow coordinates. */
  viewport: Readonly<Rect>;
  /** Flow units per pixel of the minimap. */
  scale: number;
}>;

/** What decides how far a pan or a zoom on the minimap goes. */
export type MiniMapMoveOptions = Readonly<{
  scale: number;
  size: Dimensions;
  minZoom: number;
  maxZoom: number;
  translateExtent: CoordinateExtent;
  inversePan?: boolean;
  zoomStep?: number;
}>;

/** What a minimap shows: the nodes joined with the viewport, padded. `null` bounds: there is no node. */
export const getMiniMapView: (
  nodesBounds: Rect | null,
  viewport: Viewport,
  size: Dimensions,
  minimap: Dimensions,
  offsetScale?: number,
) => MiniMapView = todo;

/** The viewport after a drag of the pointer by this many pixels on the minimap. */
export const panByMiniMap: (viewport: Viewport, delta: XYPosition, options: MiniMapMoveOptions) => Viewport = todo;

/** The viewport after a wheel movement over the minimap. */
export const zoomByMiniMap: (
  viewport: Viewport,
  sample: Pick<WheelSample, 'deltaY' | 'deltaMode' | 'modifiers'>,
  options: MiniMapMoveOptions,
  isMac: boolean,
) => Viewport = todo;
