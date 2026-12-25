// The graphs of the benchmark. Both applications draw exactly these, so nothing here knows a library.

export const GRAPHS = ['grid', 'selection', 'parent', 'woven'] as const;
/**
 * - `grid`: every node on its own.
 * - `selection`: the same with 100 nodes in the middle selected.
 * - `parent`: a group with 1000 of the nodes in it, or with all of them when there are fewer.
 * - `woven`: as `grid`, but the edges go up to two columns to the side, so a router has something to do.
 */
export type GraphKind = (typeof GRAPHS)[number];

export const VIEWS = ['fit', 'centre', 'fitted'] as const;
/**
 * - `fit`: the whole graph is in view, in a viewport that is known from the start.
 * - `centre`: the middle node, at zoom 1.
 * - `fitted`: the whole graph, and the library works out the viewport when it knows the sizes.
 */
export type View = (typeof VIEWS)[number];

/** The pane of both applications in pixels, and what stays free around a graph that is fitted into it. */
export const PANE = { width: 1200, height: 800, margin: 60 };

const NODE = { width: 100, height: 40 };
const PITCH = { x: 150, y: 100 };
/** Free space inside the group, where it can be pressed. */
const PADDING = 150;
const SELECTED = 100;
const CHILDREN = 1000;

// Types and not interfaces: these have to be assignable to `Record<string, unknown>`, as the data of a node is.
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- see above
export type BenchData = { label: string };

export interface BenchNode {
  id: string;
  type: 'bench' | 'group';
  position: { x: number; y: number };
  data: BenchData;
  parentId?: string;
  width?: number;
  height?: number;
  selected?: boolean;
}

export interface BenchEdge {
  id: string;
  source: string;
  target: string;
  selected?: boolean;
}

export interface Graph {
  nodes: BenchNode[];
  edges: BenchEdge[];
  width: number;
  height: number;
}

const columnsOf = (count: number): number => Math.ceil(Math.sqrt(count));

/** Which of `count` nodes is in the middle. */
export function middleOf(count: number): number {
  const columns = columnsOf(count);
  const rows = Math.ceil(count / columns);
  return Math.floor((rows - 1) / 2) * columns + Math.floor((columns - 1) / 2);
}

/** `count` nodes in a square, each connected to the one below it, numbered from `first`. */
function square(prefix: string, first: number, count: number, x: number, y: number): Graph {
  const columns = columnsOf(count);
  const id = (index: number): string => `${prefix}-${String(first + index)}`;
  const nodes = Array.from({ length: count }, (_, index): BenchNode => ({
    id: id(index),
    type: 'bench',
    position: { x: x + (index % columns) * PITCH.x, y: y + Math.floor(index / columns) * PITCH.y },
    data: { label: String(first + index) },
  }));
  const edges = Array.from({ length: Math.max(0, count - columns) }, (_, index): BenchEdge => ({
    id: `${id(index)}-${id(index + columns)}`,
    source: id(index),
    target: id(index + columns),
  }));
  const rows = Math.ceil(count / columns);
  return {
    nodes,
    edges,
    width: Math.max(0, columns * PITCH.x - PITCH.x + NODE.width),
    height: Math.max(0, rows * PITCH.y - PITCH.y + NODE.height),
  };
}

/**
 * A graph of `size` nodes and nearly as many edges. The ids of the nodes are `<prefix>-0` to
 * `<prefix>-<size - 1>`; the group of `parent` is number 0.
 */
export function createGraph(kind: GraphKind, size: number, prefix: string): Graph {
  if (kind === 'parent') {
    const children = square(prefix, 1, Math.min(CHILDREN, size - 1), PADDING, PADDING);
    const group: BenchNode = {
      id: `${prefix}-0`,
      type: 'group',
      position: { x: 0, y: 0 },
      data: { label: '' },
      width: children.width + 2 * PADDING,
      height: children.height + 2 * PADDING,
    };
    for (const child of children.nodes) child.parentId = group.id;
    const below = (group.height ?? 0) + PITCH.y;
    const others = square(prefix, children.nodes.length + 1, size - 1 - children.nodes.length, 0, below);
    return {
      nodes: [group, ...children.nodes, ...others.nodes],
      edges: [...children.edges, ...others.edges],
      width: Math.max(group.width ?? 0, others.width),
      height: others.nodes.length > 0 ? below + others.height : (group.height ?? 0),
    };
  }
  const graph = square(prefix, 0, size, 0, 0);
  if (kind === 'woven') {
    const columns = columnsOf(size);
    for (const [index, edge] of graph.edges.entries()) {
      const target = Math.min(size - 1, index + columns + ((index * 7919) % 5) - 2);
      edge.target = `${prefix}-${String(target)}`;
    }
  }
  if (kind === 'selection') {
    const columns = columnsOf(size);
    const side = Math.sqrt(SELECTED);
    const middle = middleOf(size);
    // The node in the middle is one of them: it is the one that is pressed.
    const left = Math.floor(middle % columns) - Math.floor((side - 1) / 2);
    const top = Math.floor(middle / columns) - Math.floor((side - 1) / 2);
    for (let index = 0; index < SELECTED; index++) {
      const node = graph.nodes[(top + Math.floor(index / side)) * columns + left + (index % side)];
      if (node) node.selected = true;
    }
  }
  return graph;
}

/** The viewport for a view of a graph. */
export function viewportOf(graph: Graph, view: View): { x: number; y: number; zoom: number } {
  if (view === 'fitted') return { x: 0, y: 0, zoom: 1 };
  const { width, height, margin } = PANE;
  if (view === 'centre') {
    const { position } = graph.nodes[middleOf(graph.nodes.length)] ?? { position: { x: 0, y: 0 } };
    return { x: width / 2 - position.x - NODE.width / 2, y: height / 2 - position.y - NODE.height / 2, zoom: 1 };
  }
  const zoom = Math.min((width - 2 * margin) / graph.width, (height - 2 * margin) / graph.height, 1);
  return { x: (width - graph.width * zoom) / 2, y: (height - graph.height * zoom) / 2, zoom };
}
