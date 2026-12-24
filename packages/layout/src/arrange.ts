import type { LayoutPadding } from './auto-layout-options';
import type { LayoutEdge, LayoutEngine, LayoutGraph, LayoutNode, LayoutPosition } from './layout-engine';

/** A node of the whole flow. Its place is relative to its parent. */
export interface FlowLayoutNode extends LayoutNode {
  readonly parentId: string | undefined;
}

/** A graph with sub-flows. */
export interface FlowLayoutGraph extends Omit<LayoutGraph, 'nodes' | 'incremental'> {
  readonly nodes: readonly FlowLayoutNode[];
}

/** Where a node goes: its top left corner relative to its parent, and the size of a parent. */
export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly width?: number;
  readonly height?: number;
}

/** What is left of the layout of one parent: the graph it was made for, and its result. */
interface LevelResult {
  readonly key: string;
  readonly positions: readonly LayoutPosition[];
}

/** The results by parent, `null` for the nodes without one. */
export type LayoutMemory = ReadonlyMap<string | null, LevelResult>;

const NO_PADDING: LayoutPadding = { top: 0, right: 0, bottom: 0, left: 0 };

/** The nodes by parent. A parent that is not in the graph, and one that is inside its own child, does not count. */
export function levelsOf(nodes: readonly FlowLayoutNode[]): ReadonlyMap<string | null, readonly FlowLayoutNode[]> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const isAbove = (id: string, start: string): boolean => {
    const seen = new Set<string>();
    for (let at: string | undefined = start; at !== undefined && !seen.has(at); at = byId.get(at)?.parentId) {
      if (at === id) return true;
      seen.add(at);
    }
    return false;
  };
  const levels = new Map<string | null, FlowLayoutNode[]>();
  for (const node of nodes) {
    const { id, parentId } = node;
    const parent = parentId !== undefined && byId.has(parentId) && !isAbove(id, parentId) ? parentId : null;
    const level = levels.get(parent);
    if (level) level.push(node);
    else levels.set(parent, [node]);
  }
  return levels;
}

/**
 * The edges by parent. An edge between two parents joins the parents: it belongs where the ways up from its two
 * ends meet. One between a node and something inside it says nothing about a layout.
 */
function edgesByLevel(
  edges: readonly LayoutEdge[],
  levels: ReadonlyMap<string | null, readonly FlowLayoutNode[]>,
): ReadonlyMap<string | null, readonly LayoutEdge[]> {
  const parents = new Map<string, string | null>();
  for (const [parent, nodes] of levels) for (const { id } of nodes) parents.set(id, parent);
  /** From the outermost parent down to the node. */
  const pathTo = (id: string): string[] => {
    const path: string[] = [];
    for (let at: string | null = id; at !== null; at = parents.get(at) ?? null) path.unshift(at);
    return path;
  };
  const result = new Map<string | null, LayoutEdge[]>();
  const add = (parent: string | null, edge: LayoutEdge): void => {
    const level = result.get(parent);
    if (level) level.push(edge);
    else result.set(parent, [edge]);
  };
  for (const edge of edges) {
    const { id, source, target } = edge;
    const sourceParent = parents.get(source);
    const targetParent = parents.get(target);
    if (sourceParent === undefined || targetParent === undefined || source === target) continue;
    // Most edges join neighbours, and need no way up.
    if (sourceParent === targetParent) {
      add(sourceParent, edge);
      continue;
    }
    const from = pathTo(source);
    const to = pathTo(target);
    const fork = from.findIndex((step, index) => step !== to[index]);
    const start = from[fork];
    const end = to[fork];
    if (start === undefined || end === undefined) continue;
    add(from[fork - 1] ?? null, { id, source: start, target: end });
  }
  return result;
}

const least = (values: readonly number[]): number => values.reduce((a, b) => Math.min(a, b), Infinity);
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Moves the result of an engine to where it belongs. Without a fixed node its top left corner is the one of the
 * space for it. With fixed nodes it goes where they are on average, but nothing sticks out of a parent.
 */
function place(
  nodes: readonly LayoutNode[],
  positions: readonly LayoutPosition[],
  padding: LayoutPadding | null,
): Map<string, Placement> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const known = positions.flatMap(({ id, x, y }) => {
    const node = byId.get(id);
    if (!node) return [];
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`The layout engine has no place for "${id}".`);
    return [{ node, x, y }];
  });
  const placements = new Map<string, Placement>();
  if (known.length === 0) return placements;

  const { left, top } = padding ?? NO_PADDING;
  const fixed = known.filter(({ node }) => node.fixed);
  const byX = fixed.map(({ node, x }) => node.x - x);
  const byY = fixed.map(({ node, y }) => node.y - y);
  const dx = fixed.length > 0 ? mean(byX) : left - least(known.map(({ x }) => x));
  const dy = fixed.length > 0 ? mean(byY) : top - least(known.map(({ y }) => y));
  for (const { node, x, y } of known) {
    if (node.fixed) continue;
    const at = { x: x + dx, y: y + dy };
    placements.set(node.id, padding ? { x: Math.max(at.x, left), y: Math.max(at.y, top) } : at);
  }
  return placements;
}

/** What {@link arrange} needs besides the graph. */
export interface ArrangeOptions {
  readonly engine: LayoutEngine;
  readonly padding: LayoutPadding;
  /** The results of the layout before, by the same engine. */
  readonly memory: LayoutMemory;
  readonly signal: AbortSignal;
}

/** Where everything goes, and what the next layout can build on. */
export interface Arrangement {
  readonly placements: ReadonlyMap<string, Placement>;
  readonly memory: LayoutMemory;
}

/**
 * Lays out a graph with sub-flows: the children of a parent as a graph of their own, then the parent with the
 * size they need among its neighbours. A graph the engine has seen before is not laid out again, so a change costs
 * the parent it happened in and the parents around it.
 */
export async function arrange(
  { nodes, edges, direction, ...spacing }: FlowLayoutGraph,
  { engine, padding, memory, signal }: ArrangeOptions,
): Promise<Arrangement> {
  const levels = levelsOf(nodes);
  const levelEdges = edgesByLevel(edges, levels);
  const placements = new Map<string, Placement>();
  const results = new Map<string | null, LevelResult>();
  const sideways = direction === 'LR' || direction === 'RL';

  /** Lays out the children of a parent and says how big they make it. */
  const layOut = async (parent: string | null, children: readonly FlowLayoutNode[]): Promise<[number, number]> => {
    const sized = await Promise.all(
      children.map(async ({ id, width, height, x, y, fixed }): Promise<LayoutNode> => {
        const node = { id, width, height, x, y, fixed };
        const inside = levels.get(id);
        if (!inside) return node;
        const [innerWidth, innerHeight] = await layOut(id, inside);
        return { ...node, width: innerWidth, height: innerHeight };
      }),
    );

    const inner = levelEdges.get(parent) ?? [];
    const key = JSON.stringify([
      direction,
      spacing,
      sized.map(({ id, width, height, x, y, fixed }) => (fixed ? [id, width, height, x, y] : [id, width, height])),
      inner.map(({ id, source, target }) => [id, source, target]),
    ]);
    const before = memory.get(parent);
    let positions = before?.key === key ? before.positions : undefined;
    if (!positions) {
      const incremental = before !== undefined;
      const inOrder = incremental ? [...sized].sort((a, b) => (sideways ? a.y - b.y : a.x - b.x)) : sized;
      const graph: LayoutGraph = { nodes: inOrder, edges: inner, direction, ...spacing, incremental };
      ({ positions } = await engine.layout(graph, signal));
    }
    results.set(parent, { key, positions });

    const placed = place(sized, positions, parent === null ? null : padding);
    let right = 0;
    let bottom = 0;
    for (const node of sized) {
      const at = placed.get(node.id) ?? node;
      right = Math.max(right, at.x + node.width);
      bottom = Math.max(bottom, at.y + node.height);
      const size = levels.has(node.id) ? { width: node.width, height: node.height } : {};
      placements.set(node.id, { x: at.x, y: at.y, ...size });
    }
    return [right + padding.right, bottom + padding.bottom];
  };

  await layOut(null, levels.get(null) ?? []);
  return { placements, memory: results };
}
