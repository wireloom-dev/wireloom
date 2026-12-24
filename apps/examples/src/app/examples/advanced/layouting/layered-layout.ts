import type { Edge, Node, XYPosition } from '@wireloom/core';

export type Direction = 'TB' | 'LR';

const size = { width: 150, height: 50 };
const gap = 50;

/**
 * A stand-in for dagre, which the workspace does not have (plan/icr/WP-336-dependencies.md). Every node gets
 * the rank one below its lowest source, and the nodes of a rank stand side by side in the order of their
 * sources. It does not minimise crossings, and it expects a graph without cycles.
 */
export function layout(nodes: readonly Node[], edges: readonly Edge[], direction: Direction): Map<string, XYPosition> {
  const ranks = new Map(nodes.map(({ id }) => [id, 0]));
  // As many rounds as there are nodes are enough for the longest path.
  nodes.forEach(() => {
    for (const { source, target } of edges) {
      ranks.set(target, Math.max(ranks.get(target) ?? 0, (ranks.get(source) ?? 0) + 1));
    }
  });

  const horizontal = direction === 'LR';
  const along = horizontal ? size.width + gap : size.height + gap;
  const across = horizontal ? size.height + gap : size.width + gap;
  const places = new Map<string, number>();
  const positions = new Map<string, XYPosition>();

  for (let rank = 0; positions.size < nodes.length && rank <= nodes.length; rank++) {
    const sourceOf = (id: string): number => {
      const sources = edges.filter((edge) => edge.target === id).map((edge) => places.get(edge.source) ?? 0);
      return sources.length > 0 ? sources.reduce((sum, place) => sum + place, 0) / sources.length : 0;
    };
    const row = nodes.filter(({ id }) => ranks.get(id) === rank).sort((a, b) => sourceOf(a.id) - sourceOf(b.id));
    row.forEach(({ id }, place) => {
      places.set(id, place);
      const a = rank * along;
      const b = place * across;
      positions.set(id, horizontal ? { x: a, y: b } : { x: b, y: a });
    });
  }
  return positions;
}
