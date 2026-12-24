import type { ForceEdge, ForceGraph, ForceLayout, ForceNode } from './force-graph';

/** A network of cards: each hangs on one of the last few, and some have a second edge to somewhere. */
export function graphOf(count: number): ForceGraph {
  // The generator of Lehmer, so that the graph is the same in every run.
  let state = 7;
  const random = (below: number): number => (state = (state * 48_271) % 2_147_483_647) % below;
  const nodes = Array.from({ length: count }, (_, index): ForceNode => ({
    id: `n${String(index)}`,
    width: 100 + random(100),
    height: 40,
    x: 0,
    y: 0,
  }));
  const edges = nodes.flatMap(({ id }, index): ForceEdge[] => {
    if (index === 0) return [];
    const near = Math.max(0, index - 60) + random(Math.min(index, 60));
    const tree = { source: `n${String(near)}`, target: id };
    return index % 5 === 0 ? [tree, { source: `n${String(random(index))}`, target: id }] : [tree];
  });
  return { nodes, edges, nodeSpacing: 40, layerSpacing: 60 };
}

/** The pairs of nodes whose boxes overlap. */
export function overlaps({ nodes }: ForceGraph, { positions }: ForceLayout): string[] {
  const boxes = nodes.map(({ width, height }, index) => ({ ...positions[index], width, height }));
  return boxes.flatMap((one, index) =>
    boxes.slice(index + 1).flatMap((two) => {
      const { x: ax = NaN, y: ay = NaN } = one;
      const { x: bx = NaN, y: by = NaN } = two;
      const apart = ax + one.width <= bx || bx + two.width <= ax || ay + one.height <= by || by + two.height <= ay;
      return apart ? [] : [`${String(one.id)} ${String(two.id)}`];
    }),
  );
}
