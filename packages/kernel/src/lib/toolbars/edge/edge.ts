/** Which part of the toolbar is at the point, in percent of its own size. */
const percentX = { left: 0, center: 50, right: 100 } as const;
const percentY = { top: 0, center: 50, bottom: 100 } as const;

/**
 * The CSS transform that puts an unscaled toolbar at a point of an edge. It is for an element at the origin
 * of the viewport with `transform-origin: 0 0`: the element is moved to the point, scaled against the zoom,
 * and shifted by percentages of itself, so its size does not have to be known.
 *
 * Ported from packages/system/src/utils/edge-toolbar.ts of xyflow at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 *
 * @param x - the point, in flow coordinates
 * @param y - the point, in flow coordinates
 * @param zoom - the zoom of the viewport
 * @param alignX - which side of the toolbar is at `x`
 * @param alignY - which side of the toolbar is at `y`
 */
export function getEdgeToolbarTransform(
  x: number,
  y: number,
  zoom: number,
  alignX: 'left' | 'center' | 'right' = 'center',
  alignY: 'top' | 'center' | 'bottom' = 'center',
): string {
  const place = `translate(${String(x)}px, ${String(y)}px) scale(${String(1 / zoom)})`;
  return `${place} translate(${String(-percentX[alignX])}%, ${String(-percentY[alignY])}%)`;
}
