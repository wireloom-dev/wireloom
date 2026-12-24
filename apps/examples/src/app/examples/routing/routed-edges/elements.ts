import { MarkerType, Position, type Edge, type Node } from '@wireloom/core';

const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  width: 150,
  height: 40,
  data: { label: id },
  // The server measures nothing. With these it draws the edges too.
  handles: [
    { type: 'target', position: Position.Top, x: 75, y: 0 },
    { type: 'source', position: Position.Bottom, x: 75, y: 40 },
  ],
  ...more,
});

export const nodes: Node[] = [
  node('Web', 0, 0),
  node('Mobile', 250, 0),
  node('Partner', 500, 0),
  node('Cache', 125, 150),
  node('Queue', 375, 150),
  node('Orders', 0, 320),
  node('Billing', 250, 320),
  node('Reports', 500, 320),
  node('Archive', 700, 420, {
    targetPosition: Position.Left,
    handles: [{ type: 'target', position: Position.Left, x: 0, y: 20 }],
  }),
];

const edge = (source: string, target: string, type = 'routed'): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  type,
  markerEnd: { type: MarkerType.ArrowClosed },
});

export const edges: Edge[] = [
  edge('Web', 'Billing'),
  edge('Web', 'Reports'),
  edge('Mobile', 'Billing'),
  edge('Mobile', 'Orders'),
  edge('Partner', 'Orders'),
  edge('Reports', 'Archive', 'corner'),
];
