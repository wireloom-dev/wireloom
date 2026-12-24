import { Position, type Align, type Rect, type Viewport } from '../../model/index.js';

/**
 * The CSS transform that puts an unscaled toolbar beside a rectangle of the flow. The numbers are pixels of
 * the flow container; the percentages are of the toolbar itself, so its size does not have to be known.
 *
 * Ported from packages/system/src/utils/node-toolbar.ts of xyflow at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 *
 * @param nodeRect - the rectangle, in flow coordinates
 * @param viewport - the viewport of the flow
 * @param position - the side of the rectangle
 * @param offset - the distance to the rectangle, in pixels that do not zoom
 * @param align - where on the side
 */
export function getNodeToolbarTransform(
  nodeRect: Rect,
  viewport: Viewport,
  position: Position,
  offset: number,
  align: Align,
): string {
  const along = align === 'start' ? 0 : align === 'end' ? 1 : 0.5;
  const { x, y, zoom } = viewport;
  let left = (nodeRect.x + nodeRect.width * along) * zoom + x;
  let top = nodeRect.y * zoom + y - offset;
  let shiftX = -100 * along;
  let shiftY = -100;

  if (position === Position.Bottom) {
    top = (nodeRect.y + nodeRect.height) * zoom + y + offset;
    shiftY = 0;
  } else if (position === Position.Left || position === Position.Right) {
    const right = position === Position.Right;
    left = right ? (nodeRect.x + nodeRect.width) * zoom + x + offset : nodeRect.x * zoom + x - offset;
    top = (nodeRect.y + nodeRect.height * along) * zoom + y;
    shiftX = right ? 0 : -100;
    shiftY = -100 * along;
  }

  const place = `translate(${String(left)}px, ${String(top)}px)`;
  return `${place} translate(${String(shiftX)}%, ${String(shiftY)}%)`;
}
