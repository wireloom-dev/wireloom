import type { Edge, Node } from '@wireloom/core';

/** A network that grows: each node is linked to one of the last few, and some to another one far away. */
export function networkOf(count: number): { nodes: Node[]; edges: Edge[] } {
  const columns = Math.ceil(Math.sqrt(count));
  const nodes = Array.from({ length: count }, (_, index): Node => ({
    id: String(index),
    position: { x: (index % columns) * 120, y: Math.floor(index / columns) * 50 },
    width: 100,
    height: 30,
    data: { label: String(index) },
  }));
  const edges = nodes.flatMap(({ id: target }, index): Edge[] => {
    const far = index > 40 && index % 25 === 4;
    return [
      ...(index > 0 ? [{ id: `e${target}`, source: String(Math.floor((index - 1) / 3)), target }] : []),
      ...(far ? [{ id: `x${target}`, source: String(index - 37), target }] : []),
    ].map((edge) => ({ ...edge, type: 'straight' }));
  });
  return { nodes, edges };
}
