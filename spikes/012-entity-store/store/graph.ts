// The benchmark and test graph: a grid, one edge per node, and node 0 as the parent of the next 1000.
import type { Edge, Node } from './model';

export function graph(size: number): { nodes: Node[]; edges: Edge[] } {
  const family = Math.min(1000, size - 1);
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  for (let i = 0; i < size; i++) {
    nodes.push({
      id: `n${String(i)}`,
      position: { x: (i % 100) * 200, y: Math.floor(i / 100) * 100 },
      parentId: i > 0 && i <= family ? 'n0' : undefined,
      data: { label: i },
    });
    if (i > 0) edges.push({ id: `e${String(i)}`, source: `n${String(i - 1)}`, target: `n${String(i)}` });
  }
  return { nodes, edges };
}
