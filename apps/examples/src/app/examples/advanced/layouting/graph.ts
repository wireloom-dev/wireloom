import { MarkerType, type Edge, type Node } from '@wireloom/core';

const node = (id: string, label: string, type = 'default'): Node => ({
  id,
  type,
  data: { label },
  position: { x: 0, y: 0 },
});

export const initialNodes: Node[] = [
  node('1', 'input', 'input'),
  ...['2', '2a', '2b', '2c', '2d', '3', '4', '5'].map((id) => node(id, `node ${id}`)),
  node('6', 'output', 'output'),
  node('7', 'output', 'output'),
];

const links = [
  ['1', '2'],
  ['1', '3'],
  ['2', '2a'],
  ['2', '2b'],
  ['2', '2c'],
  ['2c', '2d'],
  ['4', '5'],
  ['5', '6'],
  ['5', '7'],
];

export const initialEdges: Edge[] = links.map(([source = '', target = '']) => ({
  id: `e${source}-${target}`,
  source,
  target,
  type: 'smoothstep',
  markerEnd: { type: MarkerType.Arrow },
}));
