import { Position, type Edge, type Node } from '@wireloom/core';

const width = 80;
const gap = width * 2;
const sides = [
  { sourcePosition: Position.Bottom, targetPosition: Position.Top },
  { sourcePosition: Position.Right, targetPosition: Position.Left },
];
// Dark enough for white text.
const colors = [
  ['#0b4f4c', '#0c5956', '#0f6663', '#12706c', '#157873'],
  ['#0a3554', '#0f4c75', '#1b5d8b', '#22669a', '#2a6fa0'],
];
const types = ['default', 'step', 'smoothstep', 'straight', 'simplebezier'];
/** Where the target is, seen from the source: eight directions. */
const directions = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
] as const;

/** A pair of nodes for every edge type, every direction and both pairs of sides. */
export function elements(): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  sides.forEach((side, row) => {
    types.forEach((type, column) => {
      directions.forEach(([dx, dy], index) => {
        const x = index * width * 4;
        const y = column * 300 + row * types.length * 300;
        const style = {
          width: `${String(width)}px`,
          fontSize: '11px',
          color: 'white',
          background: colors[row]?.[column],
        };
        const [source, target] = [String(nodes.length), String(nodes.length + 1)];
        nodes.push(
          { id: source, position: { x, y }, data: { label: `Source ${source}` }, style, ...side },
          {
            id: target,
            position: { x: x + dx * gap, y: y + dy * gap },
            data: { label: `Target ${target}` },
            style,
            ...side,
          },
        );
        edges.push({ id: `${source}-${target}`, source, target, type });
      });
    });
  });
  return { nodes, edges };
}
