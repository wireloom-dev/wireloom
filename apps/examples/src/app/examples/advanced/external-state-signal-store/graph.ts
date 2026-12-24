import { MarkerType, type Edge, type Node } from '@wireloom/core';

const node = (id: string, label: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  data: { label },
  position: { x, y },
  ...more,
});

export const initialNodes: Node[] = [
  node('1', 'hey', 250, 0, { type: 'input' }),
  node('2', 'default node', 100, 100),
  node('3', 'custom style', 400, 100, {
    style: { background: '#D6D5E6', color: '#333', border: '1px solid #222138', width: 180 },
  }),
  node('4', 'Another default node', 250, 200),
  node('5', 'Node id: 5', 250, 325),
  node('6', 'output', 100, 480, { type: 'output' }),
  node('7', 'Another output node', 400, 450, { type: 'output' }),
];

export const initialEdges: Edge[] = [
  { id: 'e1-2', source: '1', target: '2', label: 'this is an edge label' },
  { id: 'e1-3', source: '1', target: '3' },
  { id: 'e3-4', source: '3', target: '4', animated: true, label: 'animated edge' },
  { id: 'e4-5', source: '4', target: '5', label: 'edge with arrow head', markerEnd: { type: MarkerType.ArrowClosed } },
  { id: 'e5-6', source: '5', target: '6', type: 'smoothstep', label: 'smooth step edge' },
  {
    id: 'e5-7',
    source: '5',
    target: '7',
    type: 'step',
    style: { stroke: '#f6ab6c' },
    label: 'a step edge',
    animated: true,
    labelStyle: { fill: '#f6ab6c', fontWeight: 700 },
  },
];
