import type { Box } from '@wireloom/kernel';
import { sortBy } from './sort-by';

/** The curve goes through two to the power of this many cells in each direction. A place on it is a small integer. */
const BITS = 15;
const LAST = 2 ** BITS - 1;
/** With more items than this, a place on the curve times their number is no exact number any more. */
const MOST = 2 ** (53 - 2 * BITS);

/** How far along the Hilbert curve a cell is. Cells that are close on the curve are close to each other. */
function distanceAlong(column: number, row: number): number {
  let x = column;
  let y = row;
  let distance = 0;
  for (let bit = BITS - 1; bit >= 0; bit--) {
    const right = (x >> bit) & 1;
    const down = (y >> bit) & 1;
    distance = (distance << 2) | ((3 * right) ^ down);
    if (down === 1) continue;
    // The upper quarters have the curve in another direction: turned, and the right one mirrored as well.
    const turned = right === 1 ? LAST - x : x;
    x = right === 1 ? LAST - y : y;
    y = turned;
  }
  return distance;
}

/**
 * The items in an order in which neighbours in the list are neighbours in the plane, so that each run of them makes
 * a small box.
 *
 * @param items - the items, with finite boxes
 */
export function alongHilbertCurve<Item extends Readonly<Box>>(items: readonly Item[]): Item[] {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { x, y } of items) {
    if (x < left) left = x;
    if (y < top) top = y;
    if (x > right) right = x;
    if (y > bottom) bottom = y;
  }
  /** The cell of a value; the first one when there is no width to divide, or an infinite one. */
  const cell = (value: number, from: number, to: number): number =>
    Math.floor(((value - from) / (to - from)) * LAST) || 0;

  const share = Math.ceil(items.length / MOST) || 1;
  return sortBy(items, ({ x, y }) => Math.floor(distanceAlong(cell(x, left, right), cell(y, top, bottom)) / share));
}
