/** A rectangle in pixels of the browser window. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Where one side of a menu goes on one axis: after the point, or before it when there is no room, and inside the
 * flow in any case.
 */
function along(point: number, size: number, start: number, length: number, before: boolean): number {
  const fits = before ? point - size >= start : point + size <= start + length;
  const at = before === fits ? point - size : point;
  return Math.max(start, Math.min(at, start + length - size));
}

/**
 * The top left corner of a menu opened at a point. In a right-to-left page it opens to the left of the point.
 *
 * @param point - where the menu was asked for
 * @param size - the size of the menu
 * @param bounds - the flow; a flow without a size bounds nothing
 * @param rtl - the writing direction
 */
export function placeMenu(
  point: { readonly x: number; readonly y: number },
  size: { readonly width: number; readonly height: number },
  bounds: Box,
  rtl: boolean,
): { x: number; y: number } {
  if (bounds.width <= 0 || bounds.height <= 0) return { x: rtl ? point.x - size.width : point.x, y: point.y };
  return {
    x: along(point.x, size.width, bounds.x, bounds.width, rtl),
    y: along(point.y, size.height, bounds.y, bounds.height, false),
  };
}
