import type { Edge, Node } from '@wireloom/core';

/** A grid of small nodes, each connected to the one before. */
export function grid(columns: number, rows: number): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = Array.from({ length: columns * rows }, (_, index) => ({
    id: String(index + 1),
    data: { label: `Node ${String(index + 1)}` },
    position: { x: (index % columns) * 100, y: Math.floor(index / columns) * 50 },
    style: { width: 50, height: 30, fontSize: 11 },
  }));
  const edges = nodes
    .slice(1)
    .map((node, index) => ({ id: `e${node.id}`, source: String(index + 1), target: node.id }));
  return { nodes, edges };
}
