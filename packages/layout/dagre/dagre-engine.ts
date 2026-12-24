import { Graph, layout } from '@dagrejs/dagre';
import type { LayoutEngine, LayoutGraph } from '@wireloom/layout';

/** What dagre is told besides the options every engine has. */
export interface DagreEngineOptions {
  /**
   * How nodes are assigned to layers. `network-simplex` draws the shortest edges, `longest-path` is the fastest.
   *
   * @default `'network-simplex'`
   */
  readonly ranker?: 'network-simplex' | 'tight-tree' | 'longest-path';
  /** To which side the nodes of a layer lean, such as `UL` for up and left. By default they are centred. */
  readonly align?: 'UL' | 'UR' | 'DL' | 'DR';
  /**
   * The space between two edges side by side.
   *
   * @default 20
   */
  readonly edgeSpacing?: number;
}

/** Which node stands left of which in its layer, so that dagre keeps the order. */
function orderOf({ nodes, direction }: LayoutGraph): { left: string; right: string }[] {
  const sideways = direction === 'LR' || direction === 'RL';
  // Dagre centres the nodes of a layer on one line, and the graph has them in their order along it.
  const last = new Map<number, string>();
  return nodes.flatMap(({ id, x, y, width, height }) => {
    const line = Math.round(sideways ? x + width / 2 : y + height / 2);
    const left = last.get(line);
    last.set(line, id);
    return left === undefined ? [] : [{ left, right: id }];
  });
}

/**
 * A layered layout with `@dagrejs/dagre`: small and synchronous, for graphs up to some hundred nodes. It blocks
 * the thread it runs on, so give it a worker for more, or take ELK.
 *
 * A new layout of a graph that has changed is computed from the start, but nodes in one layer keep their order.
 *
 * @param options - what only dagre has
 *
 * @example
 * ```ts
 * const layout = injectAutoLayout({ engine: dagreEngine(), direction: 'LR' });
 * ```
 */
export function dagreEngine({
  ranker = 'network-simplex',
  align,
  edgeSpacing = 20,
}: DagreEngineOptions = {}): LayoutEngine {
  return {
    layout: (given) => {
      const { nodes, edges, direction, nodeSpacing, layerSpacing, incremental } = given;
      const graph = new Graph<object, { width: number; height: number; x?: number; y?: number }, object>({
        multigraph: true,
      });
      graph.setGraph({
        rankdir: direction,
        nodesep: nodeSpacing,
        ranksep: layerSpacing,
        edgesep: edgeSpacing,
        ranker,
        ...(align && { align }),
      });
      for (const { id, width, height } of nodes) graph.setNode(id, { width, height });
      for (const { id, source, target } of edges) graph.setEdge(source, target, {}, id);
      layout(graph, incremental ? { constraints: orderOf(given) } : {});
      return {
        positions: nodes.map(({ id, width, height }) => {
          // Dagre answers with the centre.
          const { x = 0, y = 0 } = graph.node(id);
          return { id, x: x - width / 2, y: y - height / 2 };
        }),
      };
    },
  };
}
