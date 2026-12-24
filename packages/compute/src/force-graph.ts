import type { ForceTask } from './force';

/** A node of a force layout. `x` and `y` are its top left corner. */
export interface ForceNode {
  /** The id. */
  readonly id: string;
  /** The width. */
  readonly width: number;
  /** The height. */
  readonly height: number;
  /** Where the node is now. */
  readonly x: number;
  /** Where the node is now. */
  readonly y: number;
  /**
   * Whether the node stays where it is, and the others arrange themselves around it.
   *
   * @default false
   */
  readonly fixed?: boolean;
}

/** An edge of a force layout: it pulls its two nodes together. */
export interface ForceEdge {
  /** The id of the node it starts at. */
  readonly source: string;
  /** The id of the node it ends at. An edge to a node that is not in the graph, or to the same one, does not count. */
  readonly target: string;
}

/**
 * What a force layout starts from: plain data. The graph a `LayoutEngine` of `@wireloom/layout` gets is one.
 *
 * A number that is not finite counts as 0, and one beyond a billion as a billion.
 */
export interface ForceGraph {
  /** The nodes. */
  readonly nodes: readonly ForceNode[];
  /** The edges. */
  readonly edges: readonly ForceEdge[];
  /**
   * The least space between two nodes.
   *
   * @default 50
   */
  readonly nodeSpacing?: number;
  /**
   * The space an edge wants to have between its two nodes.
   *
   * @default 50
   */
  readonly layerSpacing?: number;
  /**
   * Whether the layout starts from where the nodes are, for a graph that has changed a little. It then takes a third
   * of the steps.
   *
   * @default false
   */
  readonly incremental?: boolean;
  /**
   * How much two nodes push each other away.
   *
   * @default 800
   */
  readonly repulsion?: number;
  /**
   * How many steps a new layout takes.
   *
   * @default 300
   */
  readonly steps?: number;
}

/** Where a force layout puts the top left corner of each node, in the order of the graph. */
export interface ForceLayout {
  /** The nodes with their places. */
  readonly positions: readonly { readonly id: string; readonly x: number; readonly y: number }[];
}

/** How warm a simulation starts that has only a change to settle; a new one starts with 1. */
const WARM = 0.3;
/** The angle from one node to the next on the spiral a new layout starts from. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Larger numbers are cut, so that no square and no sum in the simulation becomes infinite. */
const LIMIT = 1e9;
const finite = (value: number): number => (Number.isFinite(value) ? Math.max(-LIMIT, Math.min(LIMIT, value)) : 0);
const centerOf = ({ x, y, width, height }: ForceNode): readonly [number, number] => [
  finite(x) + finite(width) / 2,
  finite(y) + finite(height) / 2,
];

/** The point all bodies are drawn to a little: the middle of the fixed nodes, or of all when none is fixed. */
function originOf(nodes: readonly ForceNode[]): readonly [number, number] {
  const fixed = nodes.filter((node) => node.fixed);
  const around = fixed.length > 0 ? fixed : nodes;
  let [x, y] = [0, 0];
  for (const node of around) {
    const [centerX, centerY] = centerOf(node);
    x += centerX / around.length;
    y += centerY / around.length;
  }
  return [x, y];
}

/** The graph as arrays of numbers, which go to a worker without a copy. */
export function toForceTask(graph: ForceGraph): ForceTask {
  const { nodes, nodeSpacing = 50, layerSpacing = 50, incremental = false, repulsion = 800, steps = 300 } = graph;
  const [originX, originY] = originOf(nodes);
  const radii = nodes.map(({ width, height }) => Math.hypot(finite(width), finite(height)) / 2);
  const places = nodes.map((node, index): readonly [number, number] => {
    if (incremental || node.fixed) {
      const [x, y] = centerOf(node);
      return [x - originX, y - originY];
    }
    const distance = 10 * Math.sqrt(0.5 + index);
    const angle = index * GOLDEN_ANGLE;
    return [distance * Math.cos(angle), distance * Math.sin(angle)];
  });

  const indices = new Map(nodes.map(({ id }, index) => [id, index]));
  const degrees = new Map<number, number>();
  const springs = graph.edges.flatMap(({ source, target }) => {
    const [from, to] = [indices.get(source), indices.get(target)];
    if (from === undefined || to === undefined || from === to) return [];
    for (const end of [from, to]) degrees.set(end, (degrees.get(end) ?? 0) + 1);
    return [{ from, to }];
  });
  // A node with many edges is heavy: the other end moves instead, and each of its edges pulls less.
  const pulls = springs.map(({ from, to }) => {
    const [one = 1, two = 1] = [degrees.get(from), degrees.get(to)];
    return { strength: 1 / Math.min(one, two), bias: one / (one + two) };
  });

  return {
    x: Float64Array.from(places, ([x]) => x),
    y: Float64Array.from(places, ([, y]) => y),
    radius: Float64Array.from(radii, (radius) => Math.max(0, radius + finite(nodeSpacing) / 2)),
    free: Float64Array.from(nodes, ({ fixed }) => (fixed ? 0 : 1)),
    source: Uint32Array.from(springs, ({ from }) => from),
    target: Uint32Array.from(springs, ({ to }) => to),
    length: Float64Array.from(springs, ({ from, to }) => (radii[from] ?? 0) + (radii[to] ?? 0) + finite(layerSpacing)),
    strength: Float64Array.from(pulls, ({ strength }) => strength),
    bias: Float64Array.from(pulls, ({ bias }) => bias),
    repulsion: finite(repulsion),
    warmth: incremental ? WARM : 1,
    steps: Math.max(0, Math.ceil(finite(incremental ? steps / 3 : steps))),
  };
}

/** The result of a simulation in the words of the flow. */
export function toForceLayout({ nodes }: ForceGraph, x: Float64Array, y: Float64Array): ForceLayout {
  const [originX, originY] = originOf(nodes);
  return {
    positions: nodes.map((node, index) => {
      if (node.fixed) return { id: node.id, x: node.x, y: node.y };
      const left = originX + (x[index] ?? 0) - finite(node.width) / 2;
      const top = originY + (y[index] ?? 0) - finite(node.height) / 2;
      return { id: node.id, x: left, y: top };
    }),
  };
}
