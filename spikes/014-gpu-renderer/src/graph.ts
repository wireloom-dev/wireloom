// Deterministic graphs. `edges = 0` is the small demo with every hybrid case.
import type { FlowEdge } from './flow/edge-layer';
import type { FlowNode } from './flow/flow-view';

const SIZE = { width: 1200, height: 800 };

export function generate(edgeCount: number, nodeCount: number) {
  if (!edgeCount) {
    const at = (id: string, x: number, y: number): FlowNode => ({ id, position: { x, y } });
    const edge = (id: string, source: string, target: string, more: Partial<FlowEdge> = {}): FlowEdge => ({
      id,
      source,
      target,
      ...more,
    });
    return {
      nodes: [at('a', 40, 60), at('b', 320, 40), at('c', 320, 200), at('d', 620, 60), at('e', 620, 240)],
      edges: [
        edge('a-b', 'a', 'b'),
        edge('a-c', 'a', 'c', { type: 'step' }),
        edge('b-d', 'b', 'd', { type: 'straight' }),
        edge('c-d', 'c', 'd', { type: 'custom' }),
        edge('c-e', 'c', 'e', { label: 'labelled' }),
      ],
      viewport: { x: 0, y: 0, zoom: 1 },
    };
  }
  // Nodes on a grid, edges to the right within a few cells: everything is on screen when fitted.
  const count = nodeCount || 2000;
  const columns = Math.ceil(Math.sqrt(count * 0.75));
  const rows = Math.ceil(count / columns);
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const nodes: FlowNode[] = Array.from({ length: count }, (_, i) => ({
    id: `n${String(i)}`,
    position: { x: (i % columns) * 200, y: Math.floor(i / columns) * 90 },
  }));
  const edges: FlowEdge[] = Array.from({ length: edgeCount }, (_, i) => {
    const from = i % count;
    const column = Math.min(columns - 1, (from % columns) + 1 + random(3));
    const row = Math.max(0, Math.min(rows - 1, Math.floor(from / columns) - 3 + random(7)));
    const to = Math.min(count - 1, row * columns + column);
    return { id: `e${String(i)}`, source: `n${String(from)}`, target: `n${String(to)}` };
  });
  const zoom = Math.min(SIZE.width / (columns * 200), SIZE.height / (rows * 90));
  return { nodes, edges, viewport: { x: 0, y: 0, zoom } };
}
