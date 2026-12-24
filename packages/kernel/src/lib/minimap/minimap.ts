/*
 * The arithmetic of the minimap. Ported from packages/react/src/additional-components/MiniMap/MiniMap.tsx
 * and packages/system/src/xyminimap/index.ts of xyflow at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { getBoundsOfRects, rectToRendererRect } from '../geometry/index.js';
import { defaults } from '../model/index.js';
import type { CoordinateExtent, Dimensions, Rect, Viewport, WheelSample, XYPosition } from '../model/index.js';
import { scaleTo, translateBy, wheelDelta } from '../viewport/index.js';

/** What a minimap of a given size shows. */
export type MiniMapView = Readonly<{
  /** The part of the flow the minimap covers, in flow coordinates. */
  viewBox: Readonly<Rect>;
  /** The visible part of the flow, in flow coordinates. */
  viewport: Readonly<Rect>;
  /** Flow units per pixel of the minimap, before the padding is added. It is what a pan is scaled by, as upstream. */
  scale: number;
}>;

/** What decides how far a pan or a zoom on the minimap goes. */
export type MiniMapMoveOptions = Readonly<{
  /** The `scale` of the {@link MiniMapView}. */
  scale: number;
  /** The size of the pane, in screen pixels. */
  size: Dimensions;
  minZoom: number;
  maxZoom: number;
  /** The part of the flow that can be shown. */
  translateExtent: CoordinateExtent;
  /** Whether a drag moves the other way. `false` by default. */
  inversePan?: boolean;
  /** What a step of the wheel is multiplied by. 1 by default. */
  zoomStep?: number;
}>;

/**
 * What a minimap shows: the nodes joined with the viewport, centred and padded.
 *
 * @param nodesBounds - the rectangle around the visible nodes, in flow coordinates; `null` when there is none
 * @param viewport - the viewport
 * @param size - the size of the pane, in screen pixels
 * @param minimap - the size of the minimap, in screen pixels
 * @param offsetScale - the padding on each side, in pixels of the minimap; 5 by default
 */
export function getMiniMapView(
  nodesBounds: Rect | null,
  viewport: Viewport,
  size: Dimensions,
  minimap: Dimensions,
  offsetScale = 5,
): MiniMapView {
  const { x, y, zoom } = viewport;
  const visible = rectToRendererRect({ x: 0, y: 0, width: size.width, height: size.height }, [x, y, zoom]);
  const bounds = nodesBounds ? getBoundsOfRects(nodesBounds, visible) : visible;
  const scale = Math.max(bounds.width / minimap.width, bounds.height / minimap.height);
  const width = scale * minimap.width;
  const height = scale * minimap.height;
  const offset = offsetScale * scale;
  return {
    viewBox: {
      x: bounds.x - (width - bounds.width) / 2 - offset,
      y: bounds.y - (height - bounds.height) / 2 - offset,
      width: width + offset * 2,
      height: height + offset * 2,
    },
    viewport: visible,
    scale,
  };
}

/**
 * The viewport after a drag of the pointer on the minimap. The zoom stays as it is.
 *
 * @param viewport - the viewport before
 * @param delta - how far the pointer moved, in pixels of the minimap
 * @param options - the scale of the minimap, the limits and the direction
 * @returns `viewport` itself when nothing moves
 */
export function panByMiniMap(viewport: Viewport, delta: XYPosition, options: MiniMapMoveOptions): Viewport {
  // Upstream has the larger one of the zoom and its logarithm here, which is always the zoom.
  const moveScale = options.scale * viewport.zoom * (options.inversePan ? -1 : 1);
  return translateBy(viewport, { x: -delta.x * moveScale, y: -delta.y * moveScale }, options);
}

/**
 * The viewport after a turn of the wheel over the minimap: a zoom around the centre of the pane.
 *
 * @param viewport - the viewport before
 * @param sample - the turn of the wheel
 * @param options - the limits and the step
 * @param isMac - whether the platform is macOS, which reports a pinch as a wheel with the control key
 * @returns `viewport` itself when nothing changes
 */
export function zoomByMiniMap(
  viewport: Viewport,
  sample: Pick<WheelSample, 'deltaY' | 'deltaMode' | 'modifiers'>,
  options: MiniMapMoveOptions,
  isMac: boolean,
): Viewport {
  // In the order of upstream, so that the result is the same to the last digit.
  const pinch = isMac && sample.modifiers.control ? defaults.macPinchZoomFactor : 1;
  const delta = wheelDelta(sample, false) * (options.zoomStep ?? 1) * pinch;
  return scaleTo(viewport, viewport.zoom * 2 ** delta, options);
}
