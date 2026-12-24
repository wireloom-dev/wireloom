import { MarkerType, type Edge, type Node, type NodeHandle, type Position } from '@wireloom/core';

/** The size of the flows whose container is known. The stylesheet has the same numbers, see `.frame`. */
export const frame = { width: 800, height: 480 } as const;

/**
 * Where the kit draws the handle of a side: a box of 8 pixels, with its border, around the middle of the side.
 * The size of a node counts its border, and the handles are placed inside of it.
 */
export function handle(
  type: 'source' | 'target',
  position: Position,
  width: number,
  height: number,
  border = 1,
): NodeHandle {
  const [middle, center] = [width / 2 - 4, height / 2 - 4];
  const place = {
    top: { x: middle, y: border - 4 },
    bottom: { x: middle, y: height - border - 4 },
    left: { x: border - 4, y: center },
    right: { x: width - border - 4, y: center },
  }[position];
  return { type, position, ...place, width: 8, height: 8 };
}

const [width, height] = [150, 40];

/** A node of a built-in type with everything a browser would measure. */
export function box(id: string, x: number, y: number, more: Partial<Node> = {}): Node {
  return {
    id,
    position: { x, y },
    data: { label: `Node ${id}` },
    width,
    height,
    handles: [handle('target', 'top', width, height), handle('source', 'bottom', width, height)],
    ...more,
  };
}

/** Every built-in type of node, a node in a node, and each way to say a size. */
export const nodes = (): Node[] => [
  box('in', 200, 0, { type: 'input', handles: [handle('source', 'bottom', width, height)] }),
  box('left', 0, 120),
  // The size is only told, and the application makes it true with a style.
  {
    id: 'right',
    position: { x: 400, y: 120 },
    data: { label: 'Node right' },
    style: { width: '120px', height: '50px' },
    initialWidth: 120,
    initialHeight: 50,
    handles: [handle('target', 'top', 120, 50), handle('source', 'bottom', 120, 50)],
  },
  { id: 'group', type: 'group', position: { x: 0, y: 240 }, data: {}, width: 220, height: 120 },
  box('child', 30, 40, { parentId: 'group' }),
  box('out', 400, 300, { type: 'output', handles: [handle('target', 'top', width, height)] }),
];

/** Every built-in type of edge, with a label, a marker and an animation. */
export const edges = (): Edge[] => [
  { id: 'in-left', source: 'in', target: 'left', markerEnd: { type: MarkerType.ArrowClosed } },
  { id: 'in-right', source: 'in', target: 'right', type: 'smoothstep', label: 'steps' },
  { id: 'left-child', source: 'left', target: 'child', type: 'straight', animated: true },
  { id: 'right-out', source: 'right', target: 'out', type: 'step', markerStart: { type: MarkerType.Arrow } },
  { id: 'left-out', source: 'left', target: 'out', type: 'simplebezier' },
];
