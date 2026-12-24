import { cluster, hierarchy, tree, type HierarchyPointNode } from 'd3-hierarchy';
import type { LayoutEdge, LayoutEngine, LayoutNode } from '@wireloom/layout';

/** What the tree is told besides the options every engine has. */
export interface TreeEngineOptions {
  /**
   * `tree` puts each node one layer below its parent, `cluster` puts all leaves into the last layer.
   *
   * @default `'tree'`
   */
  readonly shape?: 'tree' | 'cluster';
}

interface Branch {
  /** `undefined` for the root above all roots. */
  readonly node: LayoutNode | undefined;
  readonly children: Branch[];
}

/**
 * Makes a tree of a graph: a node belongs to the first node that points to it, unless that closes a circle. The
 * other edges have no influence.
 */
function treeOf(nodes: readonly LayoutNode[], edges: readonly LayoutEdge[]): Branch {
  const branches = new Map(nodes.map((node): [string, Branch] => [node.id, { node, children: [] }]));
  const parents = new Map<string, string>();
  for (const { source, target } of edges) {
    if (parents.has(target)) continue;
    let above: string | undefined = source;
    while (above !== undefined && above !== target) above = parents.get(above);
    if (above === undefined) parents.set(target, source);
  }
  const root: Branch = { node: undefined, children: [] };
  // In the order of the nodes, not of the edges: that is the one that keeps the picture.
  for (const [id, branch] of branches) {
    const parent = parents.get(id);
    const above = parent === undefined ? undefined : branches.get(parent);
    (above ?? root).children.push(branch);
  }
  return root;
}

/**
 * A tidy tree with `d3-hierarchy`. It is synchronous and fast, also for thousands of nodes. In a graph that is no
 * tree a node hangs below the first node that points to it.
 *
 * A new layout of a graph that has changed is computed from the start, and siblings keep the order they have.
 *
 * @param options - what only the tree has
 *
 * @example
 * ```ts
 * const layout = injectAutoLayout({ engine: treeEngine(), direction: 'LR' });
 * ```
 */
export function treeEngine({ shape = 'tree' }: TreeEngineOptions = {}): LayoutEngine {
  return {
    layout: ({ nodes, edges, direction, nodeSpacing, layerSpacing }) => {
      const sideways = direction === 'LR' || direction === 'RL';
      const reversed = direction === 'BT' || direction === 'RL';
      /** The size of a node across the direction, and along it. */
      const across = (node: LayoutNode): number => (sideways ? node.height : node.width);
      const along = (node: LayoutNode): number => (sideways ? node.width : node.height);

      const half = ({ data: { node } }: HierarchyPointNode<Branch>): number => (node ? across(node) / 2 : 0);
      const root = (shape === 'tree' ? tree<Branch>() : cluster<Branch>())
        // One unit is one pixel, so the separation is the distance between two centres.
        .nodeSize([1, 1])
        .separation((a, b) => half(a) + half(b) + nodeSpacing)(hierarchy(treeOf(nodes, edges)));

      // With units of one, `y` is the number of the layer. In a cluster that is not the depth.
      const placed = root.descendants().flatMap(({ data: { node }, x, y }) => (node ? [{ node, layer: y, x }] : []));
      const layers: number[] = [];
      for (const { node, layer } of placed) layers[layer] = Math.max(layers[layer] ?? 0, along(node));
      const starts: number[] = [];
      let start = 0;
      for (const [layer, size = 0] of layers.entries()) {
        starts[layer] = start;
        // Layer 0 is the root above all roots.
        if (layer > 0) start += size + layerSpacing;
      }

      return {
        positions: placed.map(({ node, layer, x }) => {
          const a = x - across(node) / 2;
          const b = starts[layer] ?? 0;
          const c = reversed ? -b - along(node) : b;
          return { id: node.id, x: sideways ? c : a, y: sideways ? a : c };
        }),
      };
    },
  };
}
