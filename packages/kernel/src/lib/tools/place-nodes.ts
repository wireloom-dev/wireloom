import { getNodeDimensions, getUnionOfRects } from '../geometry/index.js';
import type { Node, NodeOrigin, Rect, XYPosition } from '../model/index.js';

/** What is assumed of a node nobody has measured. Larger than most, so that a guess leaves room. */
const assumed = { width: 200, height: 100 };
const gap = 40;
/** A row ends here, or where the nodes above it end when that is further to the right. */
const rowWidth = 1000;

type Placed = Readonly<Pick<Node, 'position' | 'origin' | 'width' | 'height' | 'measured'>>;

function rectOf(node: Placed, nodeOrigin: NodeOrigin): Rect {
  const { width, height } = sizeOf(node);
  const [x, y] = node.origin ?? nodeOrigin;
  return { x: node.position.x - width * x, y: node.position.y - height * y, width, height };
}

function sizeOf(node: Omit<Placed, 'position'>): typeof assumed {
  const { width, height } = getNodeDimensions(node);
  return { width: width || assumed.width, height: height || assumed.height };
}

/**
 * Positions for nodes that come without one: in rows from left to right below everything that is there, from
 * the left side of it. Without any other node the first one is at 0, 0.
 *
 * @param nodes - the nodes to place, with their size when it is known
 * @param others - the nodes with the same parent, whose positions are in the same coordinates
 * @param nodeOrigin - the origin of a node that has none of its own
 * @returns a position for each node, in order
 */
export function placeNodes(
  nodes: readonly Omit<Placed, 'position'>[],
  others: readonly Placed[],
  nodeOrigin: NodeOrigin,
): XYPosition[] {
  const taken = getUnionOfRects(others.map((node) => rectOf(node, nodeOrigin)));
  const left = taken?.x ?? 0;
  const right = left + Math.max(taken?.width ?? 0, rowWidth);
  let x = left;
  let y = taken ? taken.y + taken.height + gap : 0;
  let rowHeight = 0;
  return nodes.map((node) => {
    const { width, height } = sizeOf(node);
    if (x > left && x + width > right) {
      x = left;
      y += rowHeight + gap;
      rowHeight = 0;
    }
    const [originX, originY] = node.origin ?? nodeOrigin;
    const position = { x: x + width * originX, y: y + height * originY };
    x += width + gap;
    rowHeight = Math.max(rowHeight, height);
    return position;
  });
}
