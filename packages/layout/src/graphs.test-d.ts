import type { LayoutEdge, LayoutGraph, LayoutNode, LayoutPosition } from './layout-engine';

/* Graphs for the specs of this package. With this name the file is type checked, linted and not shipped. */

/** The nodes and edges of the upstream Layouting example. */
export const LAYOUTING = {
  nodes: ['1', '2', '2a', '2b', '2c', '2d', '3', '4', '5', '6', '7'],
  edges: [
    ['1', '2'],
    ['1', '3'],
    ['2', '2a'],
    ['2', '2b'],
    ['2', '2c'],
    ['2c', '2d'],
    ['4', '5'],
    ['5', '6'],
    ['5', '7'],
  ],
} as const;

export const edgesOf = (pairs: readonly (readonly [string, string])[]): LayoutEdge[] =>
  pairs.map(([source, target]) => ({ id: `${source}-${target}`, source, target }));

export const layoutNode = (id: string, more: Partial<LayoutNode> = {}): LayoutNode => ({
  id,
  width: 150,
  height: 50,
  x: 0,
  y: 0,
  fixed: false,
  ...more,
});

export const layoutGraph = (
  ids: readonly string[],
  pairs: readonly (readonly [string, string])[],
  more: Partial<LayoutGraph> = {},
): LayoutGraph => ({
  nodes: ids.map((id) => layoutNode(id)),
  edges: edgesOf(pairs),
  direction: 'TB',
  nodeSpacing: 50,
  layerSpacing: 50,
  incremental: false,
  ...more,
});

/** Pairs of nodes that lie on each other. */
export function overlaps(graph: LayoutGraph, positions: readonly LayoutPosition[]): string[] {
  const at = new Map(positions.map((position) => [position.id, position]));
  const boxes = graph.nodes.map((node) => ({ ...node, ...at.get(node.id) }));
  return boxes.flatMap((a, index) =>
    boxes
      .slice(index + 1)
      .filter(
        (b) =>
          a.x < b.x + b.width - 0.01 &&
          b.x < a.x + a.width - 0.01 &&
          a.y < b.y + b.height - 0.01 &&
          b.y < a.y + a.height - 0.01,
      )
      .map((b) => `${a.id} on ${b.id}`),
  );
}
