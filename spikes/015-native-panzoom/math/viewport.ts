/**
 * Pan and zoom math, pure: no imports, no DOM. Candidate for the kernel (WP-025).
 *
 * `constrainViewport`, `zoomAround` and `wheelDelta` follow d3-zoom 3.0.1 and `smoothView` follows
 * `interpolateZoom` of d3-interpolate 3.0.2, both (c) Mike Bostock, ISC. `smoothView` is the van Wijk and
 * Nuij (2003) curve with rho = sqrt(2).
 */
export interface Viewport {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
export type Point = readonly [number, number];
export type Extent = readonly [Point, Point];
export type ZoomRange = readonly [min: number, max: number];
/** Centre x, centre y and width of the visible area, in flow coordinates. */
export type View = readonly [number, number, number];
export type Interpolation = 'smooth' | 'linear';

export interface Bounds {
  readonly size: Point;
  readonly zoomRange: ZoomRange;
  readonly translateExtent: Extent;
}

export const clampZoom = (zoom: number, [min, max]: ZoomRange): number => Math.max(min, Math.min(max, zoom));

export const toFlow = (v: Viewport, [x, y]: Point): Point => [(x - v.x) / v.zoom, (y - v.y) / v.zoom];

/** The viewport with `zoom` that shows the flow point `flow` at the screen point `screen`. */
export function anchored(v: Viewport, zoom: number, screen: Point, flow: Point): Viewport {
  const x = screen[0] - flow[0] * zoom;
  const y = screen[1] - flow[1] * zoom;
  return x === v.x && y === v.y && zoom === v.zoom ? v : { x, y, zoom };
}

/** d3-zoom's default constraint. Returns `v` itself when nothing has to change. */
export function constrainViewport(v: Viewport, size: Point, [[left, top], [right, bottom]]: Extent): Viewport {
  const dx0 = (0 - v.x) / v.zoom - left;
  const dx1 = (size[0] - v.x) / v.zoom - right;
  const dy0 = (0 - v.y) / v.zoom - top;
  const dy1 = (size[1] - v.y) / v.zoom - bottom;
  // `||`, not `??`: the fallback applies when the first value is 0.
  const tx = dx1 > dx0 ? (dx0 + dx1) / 2 : Math.min(0, dx0) || Math.max(0, dx1);
  const ty = dy1 > dy0 ? (dy0 + dy1) / 2 : Math.min(0, dy0) || Math.max(0, dy1);
  return tx === 0 && ty === 0 ? v : { x: v.x + v.zoom * tx, y: v.y + v.zoom * ty, zoom: v.zoom };
}

/** Zoom to `zoom` (clamped) keeping the flow point under `point` in place, then constrain. */
export function zoomAround(v: Viewport, zoom: number, point: Point, bounds: Bounds): Viewport {
  const next = anchored(v, clampZoom(zoom, bounds.zoomRange), point, toFlow(v, point));
  return constrainViewport(next, bounds.size, bounds.translateExtent);
}

/** Move by screen pixels, then constrain. */
export function panViewport(v: Viewport, dx: number, dy: number, bounds: Bounds): Viewport {
  const next = dx === 0 && dy === 0 ? v : { x: v.x + dx, y: v.y + dy, zoom: v.zoom };
  return constrainViewport(next, bounds.size, bounds.translateExtent);
}

export interface WheelSample {
  readonly deltaX: number;
  readonly deltaY: number;
  /** 0 pixels, 1 lines, 2 pages. */
  readonly deltaMode: number;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
}

/** The exponent of 2 that a wheel step scales the zoom by. macOS reports a pinch as a wheel with `ctrlKey`. */
export function wheelDelta(e: Pick<WheelSample, 'deltaY' | 'deltaMode' | 'ctrlKey'>, mac: boolean): number {
  const factor = e.ctrlKey && mac ? 10 : 1;
  return -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * factor;
}

export type PanOnScrollMode = 'free' | 'vertical' | 'horizontal';

/** Screen pixels to scroll by, before `panOnScrollSpeed`. A line counts as 20 pixels, a page as 1 (as upstream). */
export function scrollDelta(e: WheelSample, mode: PanOnScrollMode, mac: boolean): Point {
  const unit = e.deltaMode === 1 ? 20 : 1;
  if (!mac && e.shiftKey && mode !== 'vertical') return [e.deltaY * unit, 0];
  return [mode === 'vertical' ? 0 : e.deltaX * unit, mode === 'horizontal' ? 0 : e.deltaY * unit];
}

export function panOnScroll(v: Viewport, [dx, dy]: Point, speed: number, bounds: Bounds): Viewport {
  const zoom = v.zoom || 1;
  const x = -(dx / zoom) * speed;
  const y = -(dy / zoom) * speed;
  const next = x === 0 && y === 0 ? v : { x: v.x + v.zoom * x, y: v.y + v.zoom * y, zoom: v.zoom };
  return constrainViewport(next, bounds.size, bounds.translateExtent);
}

export const cubicInOut = (t: number): number => ((t *= 2) <= 1 ? t * t * t : (t -= 2) * t * t + 2) / 2;

export function linearView(a: View, b: View): (t: number) => View {
  const lerp = (from: number, to: number, t: number) => from * (1 - t) + to * t;
  return (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function smoothView([ux0, uy0, w0]: View, [ux1, uy1, w1]: View): (t: number) => View {
  const rho = Math.SQRT2;
  const rho2 = 2;
  const rho4 = 4;
  const dx = ux1 - ux0;
  const dy = uy1 - uy0;
  const d2 = dx * dx + dy * dy;
  if (d2 < 1e-12) {
    const s = Math.log(w1 / w0) / rho;
    return (t) => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(rho * t * s)];
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1);
  const b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const length = (r1 - r0) / rho;
  const cosh = (x: number) => (Math.exp(x) + Math.exp(-x)) / 2;
  const sinh = (x: number) => (Math.exp(x) - Math.exp(-x)) / 2;
  const tanh = (x: number) => ((x = Math.exp(2 * x)) - 1) / (x + 1);
  const coshr0 = cosh(r0);
  return (t) => {
    const s = t * length;
    const u = (w0 / (rho2 * d1)) * (coshr0 * tanh(rho * s + r0) - sinh(r0));
    return [ux0 + u * dx, uy0 + u * dy, (w0 * coshr0) / cosh(rho * s + r0)];
  };
}

/**
 * The frames of a transition: interpolated in view space around `point` (default: the centre of the pane),
 * which is what makes the linear variant differ from a linear change of x, y and zoom. `t === 1` returns
 * `to` itself, so the end value has no rounding error.
 */
export function viewportTween(
  from: Viewport,
  to: Viewport,
  size: Point,
  interpolation: Interpolation,
  point: Point = [size[0] / 2, size[1] / 2],
): (t: number) => Viewport {
  const width = Math.max(size[0], size[1]);
  const view = (v: Viewport): View => [...toFlow(v, point), width / v.zoom];
  const at = (interpolation === 'linear' ? linearView : smoothView)(view(from), view(to));
  return (t) => {
    if (t === 1) return to;
    const [ux, uy, w] = at(t);
    const zoom = width / w;
    return { x: point[0] - ux * zoom, y: point[1] - uy * zoom, zoom };
  };
}
