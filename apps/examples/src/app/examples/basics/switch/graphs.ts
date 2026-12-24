import type { Edge, Node } from '@wireloom/core';

export interface Graph {
  readonly nodes: Node[];
  readonly edges: Edge[];
}

function node(id: string, label: string, x: number, y: number, type = 'default'): Node {
  return { id, type, data: { label }, position: { x, y }, className: 'light' };
}

export const flowA: Graph = {
  nodes: [
    node('1a', 'Node 1', 250, 5, 'input'),
    node('2a', 'Node 2', 100, 100),
    node('3a', 'Node 3', 400, 100),
    node('4a', 'Node 4', 400, 200),
  ],
  edges: [
    { id: 'e1-2', source: '1a', target: '2a' },
    { id: 'e1-3', source: '1a', target: '3a' },
  ],
};

export const flowB: Graph = {
  nodes: [
    node('inputb', 'Input', 300, 5, 'input'),
    node('1b', 'Node 1', 0, 100),
    node('2b', 'Node 2', 200, 100),
    node('3b', 'Node 3', 400, 100),
    node('4b', 'Node 4', 600, 100),
  ],
  edges: ['1b', '2b', '3b', '4b'].map((target, index) => ({
    id: `e${String(index + 1)}b`,
    source: 'inputb',
    target,
  })),
};
