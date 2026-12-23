/*
 * Panning and zooming as arithmetic on a viewport. The constraint and the zoom around a point are
 * adapted from d3-zoom 3.0.1 (src/zoom.js), ISC, (c) Mike Bostock; see NOTICE. xyflow uses them from
 * packages/system/src/xypanzoom/XYPanZoom.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { clamp } from '../geometry/index.js';
import type { CoordinateExtent, Dimensions, Viewport, XYPosition } from '../model/index.js';

/** The limits of a viewport. */
export type ViewportConstraints = Readonly<{
  /** The size of the pane, in screen pixels. */
  size: Readonly<Dimensions>;
  minZoom: number;
  maxZoom: number;
  /** The part of the flow that can be shown. */
  translateExtent: CoordinateExtent;
}>;

/** The flow distance to move along one axis, from what is visible beyond each end of the extent. */
function correction(beforeStart: number, afterEnd: number): number {
  // The pane is larger than the extent: centre it.
  if (afterEnd > beforeStart) return (beforeStart + afterEnd) / 2;
  return Math.min(0, beforeStart) || Math.max(0, afterEnd);
}

function keepInExtent(viewport: Viewport, size: Readonly<Dimensions>, extent: CoordinateExtent): Viewport {
  const { x, y, zoom } = viewport;
  const [[left, top], [right, bottom]] = extent;
  const dx = correction(-x / zoom - left, (size.width - x) / zoom - right);
  const dy = correction(-y / zoom - top, (size.height - y) / zoom - bottom);
  return dx === 0 && dy === 0 ? viewport : { x: x + dx * zoom, y: y + dy * zoom, zoom };
}

/**
 * A viewport inside its limits. The zoom is clamped where it is, without a fixed point; then the
 * viewport is pushed back into the extent, or centred on an axis where the pane is larger than the
 * extent.
 *
 * @param viewport - the viewport
 * @param size - the size of the pane, in screen pixels
 * @param minZoom - the smallest zoom
 * @param maxZoom - the largest zoom
 * @param translateExtent - the part of the flow that can be shown
 * @returns `viewport` itself when it is inside
 */
export function constrain(
  viewport: Viewport,
  size: Readonly<Dimensions>,
  minZoom: number,
  maxZoom: number,
  translateExtent: CoordinateExtent,
): Viewport {
  const zoom = clamp(viewport.zoom, minZoom, maxZoom);
  return keepInExtent(zoom === viewport.zoom ? viewport : { ...viewport, zoom }, size, translateExtent);
}

/**
 * Moves the viewport by screen pixels and keeps it in the translate extent: the arithmetic of `panBy`.
 * The zoom stays as it is, also when a program has set it outside the limits, as upstream. A viewport
 * outside the extent comes back also without a movement; upstream's `panBy` ignores such a call.
 *
 * @param viewport - the viewport
 * @param delta - how far the content moves on the screen
 * @param constraints - the limits
 * @returns `viewport` itself when nothing moves
 */
export function translateBy(
  viewport: Viewport,
  delta: Readonly<XYPosition>,
  constraints: ViewportConstraints,
): Viewport {
  const { x, y, zoom } = viewport;
  const moved = delta.x === 0 && delta.y === 0 ? viewport : { x: x + delta.x, y: y + delta.y, zoom };
  return constrain(
    moved,
    constraints.size,
    Math.min(zoom, constraints.minZoom),
    Math.max(zoom, constraints.maxZoom),
    constraints.translateExtent,
  );
}

/**
 * The viewport that shows a flow point at a screen point. No limit is applied: a caller that holds on
 * to a grabbed point clamps the zoom before and constrains after.
 *
 * @param viewport - the viewport before
 * @param zoom - the zoom after
 * @param screen - the point on the screen, relative to the pane
 * @param flow - the point in the flow
 * @returns `viewport` itself when it already is the answer
 */
export function placeAt(
  viewport: Viewport,
  zoom: number,
  screen: Readonly<XYPosition>,
  flow: Readonly<XYPosition>,
): Viewport {
  const x = screen.x - flow.x * zoom;
  const y = screen.y - flow.y * zoom;
  return x === viewport.x && y === viewport.y && zoom === viewport.zoom ? viewport : { x, y, zoom };
}

/**
 * Sets the zoom, within its limits, and keeps the flow point under a screen point where it is. The
 * translate extent wins over the fixed point.
 *
 * @param viewport - the viewport
 * @param zoom - the new zoom
 * @param constraints - the limits
 * @param point - the fixed point, relative to the pane; its centre by default
 * @returns `viewport` itself when nothing changes
 */
export function scaleTo(
  viewport: Viewport,
  zoom: number,
  constraints: ViewportConstraints,
  point?: Readonly<XYPosition>,
): Viewport {
  const { size, minZoom, maxZoom, translateExtent } = constraints;
  const next = clamp(zoom, minZoom, maxZoom);
  const screen = point ?? { x: size.width / 2, y: size.height / 2 };
  const flow = { x: (screen.x - viewport.x) / viewport.zoom, y: (screen.y - viewport.y) / viewport.zoom };
  // Without the test, rounding would move the viewport when the zoom does not change.
  const scaled = next === viewport.zoom ? viewport : placeAt(viewport, next, screen, flow);
  return constrain(scaled, size, minZoom, maxZoom, translateExtent);
}

/**
 * Multiplies the zoom. See {@link scaleTo}.
 *
 * @param viewport - the viewport
 * @param factor - the factor
 * @param constraints - the limits
 * @param point - the fixed point, relative to the pane; its centre by default
 * @returns `viewport` itself when nothing changes
 */
export function scaleBy(
  viewport: Viewport,
  factor: number,
  constraints: ViewportConstraints,
  point?: Readonly<XYPosition>,
): Viewport {
  return scaleTo(viewport, viewport.zoom * factor, constraints, point);
}
