import type { Signal } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import type { LayoutDirection, LayoutEngine } from './layout-engine';

/** The space between a parent and the children in it, for each side. */
export interface LayoutPadding {
  /** Above the children, where a group often has its title. */
  readonly top: number;
  /** To the right of the children. */
  readonly right: number;
  /** Below the children. */
  readonly bottom: number;
  /** To the left of the children. */
  readonly left: number;
}

/** How a layout is done. */
export interface AutoLayoutOptions {
  /** The algorithm: an adapter of this package, or your own. Make it once and keep it. */
  readonly engine: LayoutEngine;
  /**
   * Which way the edges point.
   *
   * @default `'TB'`
   */
  readonly direction?: LayoutDirection;
  /**
   * The space between two nodes side by side.
   *
   * @default 50
   */
  readonly nodeSpacing?: number;
  /**
   * The space between two layers.
   *
   * @default 50
   */
  readonly layerSpacing?: number;
  /**
   * The space between a parent and its children. The parent gets the size its children need.
   *
   * @default 20
   */
  readonly padding?: number | LayoutPadding;
  /**
   * How long the nodes travel, in milliseconds. 0 puts them in place at once, and so does the wish of the user
   * for less motion.
   *
   * @default 300
   */
  readonly duration?: number;
  /**
   * Whether `sourcePosition` and `targetPosition` of the nodes follow the direction.
   *
   * @default `false`
   */
  readonly turnHandles?: boolean;
  /**
   * Which nodes stay where they are.
   *
   * @default the nodes with `draggable: false`
   */
  readonly fixed?: (node: Node) => boolean;
  /**
   * Whether a layout runs by itself: once for the first nodes, without travelling, and again when a node or an
   * edge comes, goes or is hidden, when a node changes its size or its parent, and when these options change.
   * Undo, redo and what other people change in a shared document do not start one, because the positions come
   * with them.
   *
   * @default `false`
   */
  readonly auto?: boolean;
}

/** What one layout does differently. */
export interface AutoLayoutRunOptions extends Partial<Omit<AutoLayoutOptions, 'auto'>> {
  /**
   * Whether to forget the layouts before this one, so the result depends on nothing but the graph.
   *
   * @default `false`
   */
  readonly restart?: boolean;
}

/** Lays out the nodes of a flow. See `injectAutoLayout()`. */
export interface AutoLayout {
  /** Whether a layout is computed or nodes are travelling. */
  readonly running: Signal<boolean>;
  /**
   * Lays out the nodes, as they are after the next render and as soon as all have a size. It takes the place of a
   * layout that is still computed.
   *
   * @param options - what this one does differently
   * @returns whether the nodes have arrived: `false` when another layout or `cancel()` came first, when the flow
   *   was destroyed, and on the server. It rejects with the error of the engine
   */
  run(options?: AutoLayoutRunOptions): Promise<boolean>;
  /** Stops the layout that runs. Nodes that are travelling go back to where they came from. */
  cancel(): void;
}
