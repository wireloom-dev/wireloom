import type { Dimensions, MiniMapView, XYPosition } from '@wireloom/kernel';

const at = (...numbers: readonly number[]): string => numbers.map(String).join(',');

/**
 * The path of the mask: everything the minimap can show, with a hole where the viewport is. The outer
 * rectangle is larger than the view box, whose shape differs a little from the one of the element.
 *
 * @param view - what the minimap shows
 * @param offset - the padding of the view box, in flow units
 * @param borderRadius - the radius of the corners of the hole, in flow units
 */
export function maskPath({ viewBox, viewport }: MiniMapView, offset: number, borderRadius: number): string {
  const [right, down] = [viewBox.width + offset * 2, viewBox.height + offset * 2];
  const outside = `M${at(viewBox.x - offset, viewBox.y - offset)}h${at(right)}v${at(down)}h${at(-right)}z`;
  const { x, y, width, height } = viewport;
  // A radius beyond half a side would draw a hole that crosses itself.
  const r = Math.max(0, Math.min(borderRadius, width / 2, height / 2));
  if (!(r > 0)) return `${outside} M${at(x, y)}h${at(width)}v${at(height)}h${at(-width)}z`;
  const corner = (dx: number, dy: number): string => `a${at(r, r)} 0 0 1 ${at(dx, dy)}`;
  const [across, along] = [width - r * 2, height - r * 2];
  return (
    `${outside} M${at(x + r, y)}h${at(across)}${corner(r, r)}v${at(along)}${corner(-r, r)}` +
    `h${at(-across)}${corner(-r, -r)}v${at(-along)}${corner(r, -r)}z`
  );
}

/**
 * The place in the flow under a point of the minimap. The browser fits the view box into the element and
 * centres it, which is the default of `preserveAspectRatio`.
 *
 * @param point - the point, relative to the element
 * @param size - the size of the element, in the same pixels
 * @param view - what the minimap shows
 */
export function flowPositionAt(point: Readonly<XYPosition>, size: Dimensions, { viewBox }: MiniMapView): XYPosition {
  const scale = Math.max(viewBox.width / size.width, viewBox.height / size.height);
  return {
    x: viewBox.x + viewBox.width / 2 + (point.x - size.width / 2) * scale,
    y: viewBox.y + viewBox.height / 2 + (point.y - size.height / 2) * scale,
  };
}
