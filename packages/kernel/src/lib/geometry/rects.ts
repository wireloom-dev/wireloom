/* Rectangle helpers that xyflow does not have. */
import type { Rect, Transform, XYPosition } from '../model/index.js';

/**
 * Whether a point lies in a rectangle. The edges belong to the rectangle.
 *
 * @param rect - the rectangle
 * @param point - the point, in the same coordinates
 */
export function rectContainsPoint(rect: Readonly<Rect>, point: Readonly<XYPosition>): boolean {
  return point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.width && point.y <= rect.y + rect.height;
}

/**
 * Whether a rectangle lies completely in another one. Shared edges count as inside, so a rectangle
 * contains itself.
 *
 * @param outer - the containing rectangle
 * @param inner - the rectangle that must fit
 */
export function rectContainsRect(outer: Readonly<Rect>, inner: Readonly<Rect>): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

/**
 * The shortest distance from a point to a rectangle, 0 when the point lies in it.
 *
 * @param point - the point
 * @param rect - the rectangle, in the same coordinates
 */
export function getDistanceToRect(point: Readonly<XYPosition>, rect: Readonly<Rect>): number {
  const dx = Math.max(rect.x - point.x, 0, point.x - (rect.x + rect.width));
  const dy = Math.max(rect.y - point.y, 0, point.y - (rect.y + rect.height));
  return Math.hypot(dx, dy);
}

/**
 * The smallest rectangle around any number of rectangles. It reads the iterable once and keeps
 * none of its items, so a generator may yield one object again and again.
 *
 * @param rects - the rectangles, e.g. the values of a map
 * @returns the bounds, or `null` when there is no rectangle
 * @example
 * ```ts
 * const bounds = getUnionOfRects(rectById.values());
 * ```
 */
export function getUnionOfRects(rects: Iterable<Readonly<Rect>>): Rect | null {
  let x = Infinity;
  let y = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  let empty = true;
  for (const rect of rects) {
    x = Math.min(x, rect.x);
    y = Math.min(y, rect.y);
    x2 = Math.max(x2, rect.x + rect.width);
    y2 = Math.max(y2, rect.y + rect.height);
    empty = false;
  }
  return empty ? null : { x, y, width: x2 - x, height: y2 - y };
}

/**
 * A rectangle in screen coordinates, relative to the flow container, to flow coordinates.
 *
 * @param rect - the rectangle on the screen
 * @param transform - the transform of the viewport
 */
export function rectToRendererRect(rect: Readonly<Rect>, transform: Readonly<Transform>): Rect {
  return rectToRendererRectInto({ x: 0, y: 0, width: 0, height: 0 }, rect, transform);
}

/**
 * {@link rectToRendererRect} into a supplied object.
 *
 * @param target - receives the result; may be `rect`
 * @returns `target`
 */
export function rectToRendererRectInto<Target extends Rect>(
  target: Target,
  rect: Readonly<Rect>,
  transform: Readonly<Transform>,
): Target {
  target.x = (rect.x - transform[0]) / transform[2];
  target.y = (rect.y - transform[1]) / transform[2];
  target.width = rect.width / transform[2];
  target.height = rect.height / transform[2];
  return target;
}

/**
 * A rectangle in flow coordinates to screen coordinates, relative to the flow container.
 *
 * @param rect - the rectangle in the flow
 * @param transform - the transform of the viewport
 */
export function rendererRectToRect(rect: Readonly<Rect>, transform: Readonly<Transform>): Rect {
  return rendererRectToRectInto({ x: 0, y: 0, width: 0, height: 0 }, rect, transform);
}

/**
 * {@link rendererRectToRect} into a supplied object.
 *
 * @param target - receives the result; may be `rect`
 * @returns `target`
 */
export function rendererRectToRectInto<Target extends Rect>(
  target: Target,
  rect: Readonly<Rect>,
  transform: Readonly<Transform>,
): Target {
  target.x = rect.x * transform[2] + transform[0];
  target.y = rect.y * transform[2] + transform[1];
  target.width = rect.width * transform[2];
  target.height = rect.height * transform[2];
  return target;
}
