/*
 * An animated move of the viewport as a function of time. `interpolateZoom` is adapted from
 * d3-interpolate 3.0.2 (src/zoom.js) and the view space of a transition from d3-zoom 3.0.1
 * (src/zoom.js), both ISC, (c) Mike Bostock; see NOTICE. The curve is the one of van Wijk and Nuij,
 * "Smooth and efficient zooming and panning" (2003).
 */
import type { Dimensions, Viewport, XYPosition } from '../model/index.js';

/** What a pane shows, in flow units: the centre and the width. The space in which a transition moves. */
export type ZoomView = readonly [centerX: number, centerY: number, width: number];

/** A viewport change as a function of time. */
export type ViewportTransition = Readonly<{
  /** Milliseconds, 0 for a jump. */
  duration: number;
  /** The viewport after an elapsed time in milliseconds. */
  at: (elapsed: number) => Viewport;
}>;

/** How a transition moves. */
export type ViewportTransitionOptions = Readonly<{
  /** The size of the pane, in screen pixels. */
  size: Readonly<Dimensions>;
  /** Milliseconds. A jump when missing or not positive. */
  duration?: number | undefined;
  /** From elapsed to covered, both as a fraction; {@link easeCubicInOut} by default. */
  ease?: ((t: number) => number) | undefined;
  /** `smooth` by default: {@link interpolateZoom}, else {@link interpolateLinear}. */
  interpolate?: 'smooth' | 'linear' | undefined;
  /** The point of the pane the move is centred on; its centre by default. */
  point?: Readonly<XYPosition> | undefined;
}>;

/**
 * The default easing: slow, fast, slow.
 *
 * @param t - the elapsed fraction, 0 to 1
 */
export function easeCubicInOut(t: number): number {
  return t <= 0.5 ? 4 * t ** 3 : 1 + 4 * (t - 1) ** 3;
}

/**
 * Moves the centre and the width at constant speed.
 *
 * @param from - the view at 0
 * @param to - the view at 1
 */
export function interpolateLinear(from: ZoomView, to: ZoomView): (t: number) => ZoomView {
  const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;
  return (t) => [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)];
}

/**
 * The shortest way between two views as the eye sees it: it zooms out, moves and zooms in again.
 *
 * @param from - the view at 0
 * @param to - the view at 1
 */
export function interpolateZoom(from: ZoomView, to: ZoomView): (t: number) => ZoomView {
  // Names of the paper: w is a width, u the distance along the way, S its length; rho is the square
  // root of 2, the trade between zooming and moving.
  const [x0, y0, w0] = from;
  const [x1, y1, w1] = to;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d2 = dx * dx + dy * dy;
  // The centre stays where it is: only the width changes.
  if (d2 < 1e-12) return (t) => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(t * Math.log(w1 / w0))];

  const d1 = Math.sqrt(d2);
  // d3 writes asinh(b) as -log(sqrt(b * b + 1) - b), which is infinite for a large b.
  const r0 = -Math.asinh((w1 * w1 - w0 * w0 + 4 * d2) / (4 * w0 * d1));
  const r1 = -Math.asinh((w1 * w1 - w0 * w0 - 4 * d2) / (4 * w1 * d1));
  const coshR0 = Math.cosh(r0);
  const sinhR0 = Math.sinh(r0);
  return (t) => {
    const r = r0 + t * (r1 - r0);
    const u = (w0 / (2 * d1)) * (coshR0 * Math.tanh(r) - sinhR0);
    return [x0 + u * dx, y0 + u * dy, (w0 * coshR0) / Math.cosh(r)];
  };
}

/**
 * Describes an animated move between two viewports. It holds no timer and reads no clock.
 *
 * @param from - the viewport at 0
 * @param to - the viewport at the end
 * @param options - the size of the pane and how to move
 * @returns the duration, and `at(elapsed)`: `from` itself at 0 or before, `to` itself from the duration on
 * @example
 * ```ts
 * const { duration, at } = createViewportTransition(from, to, { size, duration: 200 });
 * at(duration / 2); // halfway
 * ```
 */
export function createViewportTransition(
  from: Viewport,
  to: Viewport,
  options: ViewportTransitionOptions,
): ViewportTransition {
  const { size, duration = 0, ease = easeCubicInOut, interpolate = 'smooth' } = options;
  if (!(duration > 0)) return { duration: 0, at: () => to };

  const point = options.point ?? { x: size.width / 2, y: size.height / 2 };
  // It cancels out; an unmeasured pane still needs a width to divide by.
  const side = Math.max(size.width, size.height) || 1;
  const view = ({ x, y, zoom }: Viewport): ZoomView => [(point.x - x) / zoom, (point.y - y) / zoom, side / zoom];
  const viewAt = (interpolate === 'linear' ? interpolateLinear : interpolateZoom)(view(from), view(to));
  return {
    duration,
    at: (elapsed) => {
      if (elapsed >= duration) return to;
      if (elapsed <= 0) return from;
      const [centerX, centerY, width] = viewAt(ease(elapsed / duration));
      const zoom = side / width;
      return { x: point.x - centerX * zoom, y: point.y - centerY * zoom, zoom };
    },
  };
}
