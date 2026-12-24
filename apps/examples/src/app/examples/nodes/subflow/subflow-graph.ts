import { MarkerType, type Edge, type Node } from '@wireloom/core';

const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: `Node ${id}` },
  className: 'light',
  ...more,
});

// The children come before their parents on purpose: the order of the array does not matter.
export const initialNodes: Node[] = [
  node('1', -200, -500, { type: 'input', origin: [0.5, 0.5] }),
  node('4', 100, 200, {
    origin: [0, 0],
    style: { backgroundColor: 'rgba(255, 50, 50, 0.5)', width: 500, height: 300 },
  }),
  node('4a', -15, -15, {
    parentId: '4',
    origin: [0, 0],
    extent: [
      [0, 0],
      [300, 100],
    ],
  }),
  node('4b', 100, 60, {
    parentId: '4',
    style: { backgroundColor: 'rgba(50, 50, 255, 0.5)', width: 300, height: 200 },
  }),
  node('4b1', 40, 20, { parentId: '4b', origin: [0.5, 0.5] }),
  node('4b2', 20, 100, { parentId: '4b' }),
  node('5', 650, 250, { style: { width: 100, height: 100 } }),
  node('5a', -100, -100, { parentId: '5', extent: 'parent' }),
  node('5b', 200, 200, { parentId: '5', expandParent: true }),
  node('2', 100, 100),
  node('3', 400, 100),
].reverse();

export const initialEdges: Edge[] = [
  {
    id: 'e1-2',
    source: '1',
    target: '2',
    markerEnd: { type: MarkerType.Arrow, strokeWidth: 2, width: 15, height: 15, color: '#f00' },
  },
  { id: 'e1-3', source: '1', target: '3' },
  { id: 'e3-4', source: '3', target: '4' },
  { id: 'e3-4b', source: '3', target: '4b' },
  { id: 'e4a-4b1', source: '4a', target: '4b1' },
  { id: 'e4a-4b2', source: '4a', target: '4b2' },
  { id: 'e4b1-4b2', source: '4b1', target: '4b2' },
];
