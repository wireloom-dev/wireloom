/**
 * Which way the edges point: from top to bottom, from left to right, or the opposite. An engine without a
 * direction, such as a force layout, ignores it.
 */
export type LayoutDirection = 'TB' | 'LR' | 'BT' | 'RL';

/** A node as an engine sees it. `x` and `y` are its top left corner. */
export interface LayoutNode {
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
  /** Whether the node stays where it is. An engine that can lays the others out around it; one that cannot ignores it. */
  readonly fixed: boolean;
}

/** An edge between two nodes of the graph. Several may join the same two; none joins a node to itself. */
export interface LayoutEdge {
  /** The id. */
  readonly id: string;
  /** The id of the node it starts at. */
  readonly source: string;
  /** The id of the node it ends at. */
  readonly target: string;
}

/**
 * What an engine lays out: plain data that survives `structuredClone`, so that it can go to a worker.
 *
 * It is flat. A flow with sub-flows is laid out as one graph for each parent, the children first.
 */
export interface LayoutGraph {
  /**
   * The nodes, in the order of the flow. When `incremental` is true, in the order in which they stand side by
   * side now, so that an engine that breaks ties by the order keeps the picture.
   */
  readonly nodes: readonly LayoutNode[];
  /** The edges, in the order of the flow. Both ends are in `nodes`. */
  readonly edges: readonly LayoutEdge[];
  /** Which way the edges point. */
  readonly direction: LayoutDirection;
  /** The space between two nodes side by side. */
  readonly nodeSpacing: number;
  /** The space between two layers. */
  readonly layerSpacing: number;
  /**
   * Whether an earlier version of this graph has been laid out, so `x` and `y` are worth keeping. An engine
   * that can starts from there; one that cannot ignores it.
   */
  readonly incremental: boolean;
}

/** Where an engine puts the top left corner of a node. */
export interface LayoutPosition {
  /** The node. */
  readonly id: string;
  /** Left. */
  readonly x: number;
  /** Top. */
  readonly y: number;
}

/** What an engine returns, plain data as well. */
export interface LayoutResult {
  /**
   * The nodes in any order. Only their places relative to each other count. A node that is missing stays where
   * it is.
   */
  readonly positions: readonly LayoutPosition[];
}

/**
 * A layout algorithm. The adapters of this package implement it, and an engine of your own is used the same way.
 *
 * An engine keeps nothing of a graph, so one engine can serve several flows at the same time.
 *
 * @example
 * ```ts
 * const column: LayoutEngine = {
 *   layout: ({ nodes, layerSpacing }) => {
 *     let y = 0;
 *     return {
 *       positions: nodes.map(({ id, height }) => {
 *         const top = y;
 *         y += height + layerSpacing;
 *         return { id, x: 0, y: top };
 *       }),
 *     };
 *   },
 * };
 * ```
 */
export interface LayoutEngine {
  /**
   * Lays out a graph.
   *
   * @param graph - the nodes, the edges and how to lay them out
   * @param signal - is aborted when nobody waits for the result any more. The answer is ignored then, so an
   *   engine may reject, or never answer
   * @returns the positions, at once or later
   */
  layout(graph: LayoutGraph, signal: AbortSignal): LayoutResult | Promise<LayoutResult>;
  /**
   * Lets go of what the engine keeps between two layouts, such as a worker. Called when a flow that has used it
   * is destroyed. The engine can be used again afterwards.
   */
  release?(): void;
}
