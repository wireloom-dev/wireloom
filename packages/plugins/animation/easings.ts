/*
 * Easings for `animateNodes()` and for the transitions of the viewport: both take `(t: number) => number`,
 * from the elapsed fraction to the covered one. The default of both is `easeCubicInOut` of the kernel.
 */

/**
 * The same speed all the way.
 *
 * @param t - the elapsed fraction, 0 to 1
 */
export function easeLinear(t: number): number {
  return t;
}

/**
 * Slow at the start.
 *
 * @param t - the elapsed fraction, 0 to 1
 */
export function easeCubicIn(t: number): number {
  return t ** 3;
}

/**
 * Slow at the end.
 *
 * @param t - the elapsed fraction, 0 to 1
 *
 * @example
 * ```ts
 * await flow.setCenter(200, 100, { duration: 300, ease: easeCubicOut });
 * ```
 */
export function easeCubicOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * Gently slow at both ends.
 *
 * @param t - the elapsed fraction, 0 to 1
 */
export function easeSineInOut(t: number): number {
  return (1 - Math.cos(Math.PI * t)) / 2;
}

/** How far `easeBackOut` goes past its target, as in d3-ease. */
const OVERSHOOT = 1.70158;

/**
 * Goes a little past the target and comes back.
 *
 * @param t - the elapsed fraction, 0 to 1
 */
export function easeBackOut(t: number): number {
  const u = t - 1;
  return u * u * ((OVERSHOOT + 1) * u + OVERSHOOT) + 1;
}
