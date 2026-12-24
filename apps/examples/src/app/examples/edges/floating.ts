// The geometry of a floating edge: it starts and ends where the line between the centres of two nodes crosses
// their borders, so it needs no handle.
import { Position, type InternalNode, type Rect, type XYPosition } from '@wireloom/core';

/** The rectangle a measured node takes on the canvas. */
export function rectOf({ internals, measured }: InternalNode): Rect {
  const { x, y } = internals.positionAbsolute;
  return { x, y, width: measured.width ?? 0, height: measured.height ?? 0 };
}

/** Where the line from the centre of `from` to `toward` crosses the border of `from`, and on which side. */
function border(from: Rect, toward: XYPosition): XYPosition & { side: Position } {
  const [w, h] = [from.width / 2, from.height / 2];
  const [cx, cy] = [from.x + w, from.y + h];
  const [dx, dy] = [toward.x - cx, toward.y - cy];
  // How far along the line the first of the two borders is.
  const horizontal = Math.abs(dx) * h > Math.abs(dy) * w;
  const scale = horizontal ? w / Math.abs(dx) : h / (Math.abs(dy) || 1);
  const side = horizontal ? (dx > 0 ? Position.Right : Position.Left) : dy > 0 ? Position.Bottom : Position.Top;
  return { x: cx + dx * scale, y: cy + dy * scale, side };
}

const centre = ({ x, y, width, height }: Rect): XYPosition => ({ x: x + width / 2, y: y + height / 2 });

/** The ends of an edge between two rectangles, as the path functions take them. */
export function floatingEnds(source: Rect, target: Rect) {
  const from = border(source, centre(target));
  const to = border(target, centre(source));
  return {
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: from.side,
    targetX: to.x,
    targetY: to.y,
    targetPosition: to.side,
  };
}
