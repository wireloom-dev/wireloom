import type { Dimensions, Viewport } from '@wireloom/kernel';

/** Whether two lists have the same items in the same order. */
export function sameItems<Item>(
  a: readonly Item[],
  b: readonly Item[],
  same: (a: Item, b: Item) => boolean = Object.is,
): boolean {
  return a === b || (a.length === b.length && a.every((item, index) => same(item, b[index] as Item)));
}

/** Whether two sizes are the same. */
export const sameSize = (a: Partial<Dimensions> | undefined, b: Partial<Dimensions> | undefined): boolean =>
  a?.width === b?.width && a?.height === b?.height;

/** Whether two viewports show the same. */
export const sameViewport = (a: Viewport, b: Viewport): boolean => a.x === b.x && a.y === b.y && a.zoom === b.zoom;
