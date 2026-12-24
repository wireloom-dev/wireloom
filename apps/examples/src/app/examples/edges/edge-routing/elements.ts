import { Position, type Edge, type Node } from '@wireloom/core';

const { Top, Right, Bottom, Left } = Position;

/** One row per pair: the ids, where the source and the target are, their sides, and options of the path. */
const pairs: [[number, number, Position], [number, number, Position], NonNullable<Edge['pathOptions']>?, string?][] = [
  [[50, -100, Right], [-100, 0, Left], { offset: 30 }],
  [[-100, 250, Right], [50, 150, Right], { borderRadius: 2 }],
  [
    [-100, 450, Right],
    [100, 400, Top],
  ],
  [
    [100, 700, Right],
    [-100, 600, Bottom],
  ],
  [[300, 0, Right], [600, 150, Left], { stepPosition: 0.2 }, 'stepPosition: 0.2'],
  [[300, 300, Right], [600, 450, Left], { stepPosition: 0.5 }, 'stepPosition: 0.5 (default)'],
  [[300, 600, Right], [600, 750, Left], { stepPosition: 0.8 }, 'stepPosition: 0.8'],
  [[800, 0, Bottom], [950, 150, Top], { stepPosition: 0.2 }, 'stepPosition: 0.2'],
  [[800, 300, Bottom], [950, 450, Top], { stepPosition: 0.5 }, 'stepPosition: 0.5'],
  [[800, 600, Bottom], [950, 750, Top], { stepPosition: 0.8 }, 'stepPosition: 0.8'],
];

function node(id: string, label: string, [x, y, side]: [number, number, Position]): Node {
  return { id, position: { x, y }, data: { label }, sourcePosition: side, targetPosition: side };
}

export const nodes: Node[] = pairs.flatMap(([source, target], index) => [
  node(`s${String(index)}`, 'Source', source),
  node(`t${String(index)}`, 'Target', target),
]);

export const edges: Edge[] = pairs.map(([, , pathOptions, label], index) => ({
  id: `e${String(index)}`,
  source: `s${String(index)}`,
  target: `t${String(index)}`,
  ...(pathOptions && { pathOptions }),
  ...(label && { label }),
}));
