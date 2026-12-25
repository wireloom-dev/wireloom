import type { Edge, Node, Viewport } from '@wireloom/core';

export const PANE = { width: 1200, height: 800 };
export const NODE = { width: 150, height: 50 };
const PITCH = { x: 200, y: 130 };

export type Data = { label: string };

/** `near`: the middle of the graph at zoom 1, about 40 nodes. `mid`: at zoom 0.25, about 700. `far`: all of it. */
export type View = 'near' | 'mid' | 'far';

/** The index of the node in the middle, which the scenarios press. */
export const middle = (count: number): number => {
  const columns = Math.ceil(Math.sqrt(count));
  return Math.floor(count / columns / 2) * columns + Math.floor(columns / 2);
};

/** The nodes around the middle, nearest first by rows and columns: what "drag many" selects. */
export function around(count: number, many: number): number[] {
  const columns = Math.ceil(Math.sqrt(count));
  const side = Math.ceil(Math.sqrt(many));
  const centre = middle(count);
  const row = Math.max(0, Math.floor(centre / columns) - Math.floor(side / 2));
  const column = Math.max(0, (centre % columns) - Math.floor(side / 2));
  return Array.from({ length: side * side }, (_, i) => (row + Math.floor(i / side)) * columns + column + (i % side))
    .filter((index) => index < count)
    .slice(0, many);
}

export const handles = [
  { type: 'target' as const, position: 'top' as const, x: 72, y: -3, width: 6, height: 6 },
  { type: 'source' as const, position: 'bottom' as const, x: 72, y: 47, width: 6, height: 6 },
];

/** Nodes in a grid, and 1.2 edges for each to nodes at most three columns and rows away. The same each time. */
export function createGraph(count: number, isMeasured: boolean): { nodes: Node<Data>[]; edges: Edge[] } {
  const columns = Math.ceil(Math.sqrt(count));
  let seed = 7;
  const random = (below: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  const nodes = Array.from({ length: count }, (_, index): Node<Data> => ({
    id: `n${String(index)}`,
    type: 'plain',
    position: { x: (index % columns) * PITCH.x, y: Math.floor(index / columns) * PITCH.y },
    data: { label: `Step ${String(index)}` },
    // A node of unknown size has to be rendered once, wherever it is.
    ...(isMeasured ? { ...NODE, handles } : {}),
  }));
  const edges = Array.from({ length: Math.round(count * 1.2) }, (_, index): Edge => {
    const from = index < count ? index : random(count);
    let to = from;
    while (to === from || to >= count) {
      const row = Math.max(0, Math.floor(from / columns) + random(7) - 3);
      to = row * columns + Math.min(columns - 1, Math.max(0, (from % columns) + random(7) - 3));
    }
    return { id: `e${String(index)}`, source: `n${String(from)}`, target: `n${String(to)}` };
  });
  return { nodes, edges };
}

export function viewportOf(count: number, view: View): Viewport {
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const size = { width: columns * PITCH.x, height: rows * PITCH.y };
  const zoom = {
    near: 1,
    mid: 0.25,
    far: Math.min(PANE.width / size.width, PANE.height / size.height),
  }[view];
  const index = middle(count);
  const centre =
    view === 'far'
      ? { x: size.width / 2, y: size.height / 2 }
      : {
          x: (index % columns) * PITCH.x + NODE.width / 2,
          y: Math.floor(index / columns) * PITCH.y + NODE.height / 2,
        };
  return { x: PANE.width / 2 - centre.x * zoom, y: PANE.height / 2 - centre.y * zoom, zoom };
}
