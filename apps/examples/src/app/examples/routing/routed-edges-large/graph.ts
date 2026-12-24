import type { Edge, Node } from '@wireloom/core';

/** Rows of nodes, each joined to one near it in the next row, and some to one six rows further down. */
export function graphOf(count: number, type: string): { nodes: Node[]; edges: Edge[] } {
  const columns = Math.ceil(Math.sqrt(count));
  const nodes = Array.from({ length: count }, (_, index): Node => ({
    id: String(index),
    position: { x: (index % columns) * 180, y: Math.floor(index / columns) * 110 },
    width: 100,
    height: 40,
    data: { label: String(index) },
  }));
  const edges = nodes.flatMap(({ id: source }, index): Edge[] => {
    const near = index + columns + ((index * 7919) % 5) - 2;
    const far = index % 20 === 0 ? index + columns * 6 + 3 : count;
    return [near, far].flatMap((target) =>
      target < count ? [{ id: `${source}-${String(target)}`, source, target: String(target), type }] : [],
    );
  });
  return { nodes, edges };
}
