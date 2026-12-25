import type { XYPosition } from '@wireloom/kernel';

/** Which way the edges of a flow point: down, to the right, up or to the left. */
export type FlowDirection = 'TB' | 'LR' | 'BT' | 'RL';

/** A node as an engine sees it. `x` and `y` are its top left corner. */
export interface FlowLayoutNode {
  /** The id of the node. */
  readonly id: string;
  /** The left edge. */
  readonly x: number;
  /** The top edge. */
  readonly y: number;
  /** The width, estimated until the browser has measured the node. */
  readonly width: number;
  /** The height, estimated until the browser has measured the node. */
  readonly height: number;
  /** Whether the agent or the user has given it its place. */
  readonly fixed: boolean;
}

/** What an engine lays out. */
export interface FlowLayoutGraph {
  /** All nodes, the fixed ones among them. */
  readonly nodes: readonly FlowLayoutNode[];
  /** Both ends are in `nodes`, and they are not the same node. */
  readonly edges: readonly { readonly id: string; readonly source: string; readonly target: string }[];
  /** Which way the edges point. */
  readonly direction: FlowDirection;
  /** The space between two nodes side by side. */
  readonly nodeSpacing: number;
  /** The space between two layers. */
  readonly layerSpacing: number;
  /** Whether an earlier version of the graph has been laid out. */
  readonly incremental: boolean;
}

/** Where an engine puts the nodes. */
export interface FlowLayoutResult {
  /** The top left corner of each node. A fixed node stays; if it is elsewhere here, the others shift with it. */
  readonly positions: readonly { readonly id: string; readonly x: number; readonly y: number }[];
}

/**
 * What lays out the nodes an agent gives no place. It has the shape of the `LayoutEngine` of `@wireloom/layout`, so
 * each of its engines fits, and this package does not need it.
 */
export interface FlowLayoutEngine {
  /**
   * Lays out the nodes that are not fixed.
   *
   * @param graph - the nodes with their sizes, and the edges
   * @param signal - aborted when the result is no longer needed
   */
  layout(graph: FlowLayoutGraph, signal: AbortSignal): FlowLayoutResult | Promise<FlowLayoutResult>;
}

/** A node on its way through the layout, with its ends in both directions. */
interface Placed {
  readonly id: string;
  /** How much room it takes beside its neighbours, and from one layer to the next. */
  readonly across: number;
  readonly along: number;
  readonly before: Placed[];
  readonly after: Placed[];
  layer: number;
  /** The middle, across. */
  middle: number;
}

/** How often the order inside the layers is improved. More changes little in a diagram that people read. */
const sweeps = 4;

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * The nodes such that each comes after the ones it hangs on. An edge that closes a circle is taken out of the
 * nodes on the way, which breaks the circle. Without recursion: a chain may be as long as the limits allow.
 */
function sorted(nodes: readonly Placed[]): Placed[] {
  const done: Placed[] = [];
  const state = new Map<Placed, 'open' | 'done'>();
  // Start where nothing leads to, so that a circle is cut where it goes back and not in the middle.
  for (const start of [...nodes].sort((a, b) => Math.min(a.before.length, 1) - Math.min(b.before.length, 1))) {
    const stack = [{ node: start, next: 0 }];
    if (state.has(start)) continue;
    state.set(start, 'open');
    for (let top = stack.at(-1); top; top = stack.at(-1)) {
      const { node } = top;
      const child = node.after[top.next];
      if (!child) {
        state.set(node, 'done');
        done.push(node);
        stack.pop();
      } else if (state.get(child) === 'open') {
        node.after.splice(top.next, 1);
        child.before.splice(child.before.indexOf(node), 1);
      } else {
        top.next += 1;
        if (state.has(child)) continue;
        state.set(child, 'open');
        stack.push({ node: child, next: 0 });
      }
    }
  }
  return done.reverse();
}

/** Puts the nodes of a layer side by side in their order, each as near to the middle it wants as there is room. */
function spread(layer: readonly Placed[], wanted: readonly number[], spacing: number): void {
  let edge = -Infinity;
  const offsets: number[] = [];
  layer.forEach((node, index) => {
    const want = wanted[index] ?? 0;
    node.middle = Math.max(want, edge + node.across / 2);
    edge = node.middle + node.across / 2 + spacing;
    offsets.push(want - node.middle);
  });
  // Each was only ever pushed one way. All go back by the same, so that nothing overlaps and the middle stays.
  const back = mean(offsets);
  for (const node of layer) node.middle += back;
}

/**
 * A small layered layout: each node in a layer after the nodes that lead to it. It is enough for the diagrams of an
 * answer. It draws no edge around a node, so a large graph is better off with an engine of `@wireloom/layout`.
 */
export const layeredLayout = {
  layout({ nodes, edges, direction, nodeSpacing, layerSpacing }: FlowLayoutGraph): FlowLayoutResult {
    const isSideways = direction === 'LR' || direction === 'RL';
    const all = nodes.map(({ id, width, height }): Placed => ({
      id,
      across: isSideways ? height : width,
      along: isSideways ? width : height,
      before: [],
      after: [],
      layer: 0,
      middle: 0,
    }));
    const byId = new Map(all.map((node) => [node.id, node]));
    for (const edge of edges) {
      const [source, target] = [byId.get(edge.source), byId.get(edge.target)];
      if (!source || !target || source === target) continue;
      source.after.push(target);
      target.before.push(source);
    }

    const layers: Placed[][] = [];
    for (const node of sorted(all)) node.layer = Math.max(-1, ...node.before.map(({ layer }) => layer)) + 1;
    // In the order of the agent, which is the first guess of who stands beside whom.
    for (const node of all) (layers[node.layer] ??= []).push(node);

    for (const layer of layers)
      spread(
        layer,
        layer.map(() => 0),
        nodeSpacing,
      );
    for (let sweep = 0; sweep < sweeps; sweep += 1) {
      const isDown = sweep % 2 === 0;
      for (const layer of isDown ? layers : [...layers].reverse()) {
        const wants = new Map(
          layer.map((node) => {
            const near = isDown ? node.before : node.after;
            return [node, near.length > 0 ? mean(near.map(({ middle }) => middle)) : node.middle];
          }),
        );
        layer.sort((a, b) => (wants.get(a) ?? 0) - (wants.get(b) ?? 0));
        spread(
          layer,
          layer.map((node) => wants.get(node) ?? 0),
          nodeSpacing,
        );
      }
    }

    const isBackwards = direction === 'BT' || direction === 'RL';
    let start = 0;
    return {
      positions: layers.flatMap((layer) => {
        const depth = Math.max(...layer.map(({ along }) => along));
        const from = start;
        start += depth + layerSpacing;
        return layer.map(({ id, across, along, middle }) => {
          const main = from + (depth - along) / 2;
          const [a, b] = [isBackwards ? -main - along : main, middle - across / 2];
          return isSideways ? { id, x: a, y: b } : { id, x: b, y: a };
        });
      }),
    };
  },
} satisfies FlowLayoutEngine;

const middleOf = ({ x, y }: XYPosition, { width, height }: FlowLayoutNode): XYPosition => ({
  x: x + width / 2,
  y: y + height / 2,
});

/**
 * Where the nodes without a place go: where the engine puts them, moved as a whole so that they stand to the nodes
 * with a place as the engine meant it, and past any of those they would cover.
 *
 * @param graph - what was laid out
 * @param result - what the engine answered
 * @returns the places of the nodes that are not fixed
 */
export function settle(
  { nodes, direction, nodeSpacing }: FlowLayoutGraph,
  result: FlowLayoutResult,
): Map<string, XYPosition> {
  const laid = new Map<string, XYPosition>();
  const ids = new Set(nodes.map(({ id }) => id));
  for (const { id, x, y } of result.positions) {
    if (ids.has(id) && Number.isFinite(x) && Number.isFinite(y)) laid.set(id, { x, y });
  }
  const fixed = nodes.filter((node) => node.fixed);
  const anchors = fixed.flatMap((node) => {
    const at = laid.get(node.id);
    if (!at) return [];
    const [is, was] = [middleOf(node, node), middleOf(at, node)];
    return [{ x: is.x - was.x, y: is.y - was.y }];
  });
  // Without anything to stand to, the diagram starts at 0, 0, which a flow shows before it can fit the view.
  const ofAxis = (axis: 'x' | 'y'): number =>
    anchors.length > 0
      ? mean(anchors.map((each) => each[axis]))
      : -[...laid.values()].reduce((least, at) => Math.min(least, at[axis]), Infinity);
  const shift = { x: ofAxis('x'), y: ofAxis('y') };
  const isSideways = direction === 'LR' || direction === 'RL';

  const taken = [...fixed];
  const places = new Map<string, XYPosition>();
  for (const node of nodes) {
    const at = laid.get(node.id);
    if (node.fixed || !at) continue;
    let [x, y] = [Math.round(at.x + shift.x), Math.round(at.y + shift.y)];
    // Without a fixed node, the engine has seen to it. Otherwise it only ever moves on, so this comes to an end.
    const cover = (): FlowLayoutNode | undefined =>
      taken.find(
        (other) =>
          x < other.x + other.width &&
          other.x < x + node.width &&
          y < other.y + other.height &&
          other.y < y + node.height,
      );
    for (let other = fixed.length > 0 && cover(); other; other = cover()) {
      if (isSideways) y = other.y + other.height + nodeSpacing;
      else x = other.x + other.width + nodeSpacing;
    }
    taken.push({ ...node, x, y });
    places.set(node.id, { x, y });
  }
  return places;
}
