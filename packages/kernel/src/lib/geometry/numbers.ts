/* Ported from xyflow packages/system/src/utils/general.ts at 510a0c407862637b4ee4e8c43ef17174e770fce0. */

/**
 * Keeps a number between two bounds. The upper bound wins when the bounds are in the wrong order.
 *
 * @param value - the number
 * @param min - the lower bound, 0 by default
 * @param max - the upper bound, 1 by default
 */
export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(Math.max(value, min), max);
}

/** Whether a value is a finite number. */
export function isNumeric(value: unknown): value is number {
  return Number.isFinite(value);
}
