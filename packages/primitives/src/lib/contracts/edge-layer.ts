import type { WritableSignal } from '@angular/core';
import type { Edge, Viewport } from '@wireloom/kernel';
import type { EdgesState } from './edges-state';

/** The flags of an edge in {@link EdgeScene.flags}, combined with `|`. */
export const edgeFlags = {
  /** The edge is selected. */
  selected: 1,
  /** The edge is hidden and must not be drawn. */
  hidden: 2,
} as const;

/** The geometry of many edges in flat arrays, so it can go to a GPU, a worker or WebAssembly as it is. */
export interface EdgeScene {
  /** The edges, for what is not geometry: marker, label, style and class. */
  readonly edges: Edge[];
  /** Cubic curves, eight numbers each: start, two control points, end, in flow coordinates. */
  readonly curves: Float32Array;
  /** Where the curves of edge `i` start: they are `first[i]` to `first[i + 1]`. One entry more than edges. */
  readonly first: Uint32Array;
  /** The {@link edgeFlags} of each edge. */
  readonly flags: Uint8Array;
  /** The width of the area around each edge that reacts to a pointer. */
  readonly interaction: Float32Array;
}

/** What part of the flow is drawn, and how large. */
export type EdgeLayerView = Readonly<
  Viewport & {
    /** The width of the canvas in CSS pixels. */
    width: number;
    /** The height of the canvas in CSS pixels. */
    height: number;
    /** Device pixels per CSS pixel. */
    dpr: number;
  }
>;

/** Draws edges on one canvas. */
export interface EdgeRenderer {
  /**
   * Takes a new set of edges. The arrays stay the caller's and may be written to later.
   *
   * @param scene - all edges
   */
  setScene(scene: EdgeScene): void;
  /**
   * Reads some edges again after the arrays were written to.
   *
   * @param edges - their positions in the scene
   */
  update(edges: readonly number[]): void;
  /**
   * Draws everything.
   *
   * @param view - the viewport and the size of the canvas
   */
  draw(view: EdgeLayerView): void;
  /** Frees what the renderer holds. */
  destroy(): void;
}

/** What can draw the edges of a flow. */
export type EdgeRendererName = 'svg' | 'canvas' | 'webgl';

/** What draws the edges of one flow, and what else could. */
export interface EdgeRendererChoice {
  /** What there is to choose from. */
  readonly available: readonly EdgeRendererName[];
  /** What draws them now. Write to it to change it while the flow runs. */
  readonly current: WritableSignal<EdgeRendererName>;
}

/**
 * The renderer seam for edges. The default draws none, so every edge is SVG.
 *
 * - **Invariant.** An edge is drawn by the layer or by SVG, never by both. Edges the layer declines
 *   stay SVG: custom ones, animated ones, whatever it cannot draw.
 * - **Pointer.** A layer is not asked what is under the pointer. That is `SpatialService.edgesAt`,
 *   the same for every layer.
 * - **Updates.** `wlEdgeLayer` calls `setScene` when edges come or go, `update` when some move and
 *   `draw` at most once per frame.
 * - **Server.** `create` is never called. The HTML of the server has SVG edges.
 */
export abstract class EdgeLayer {
  /**
   * Whether the layer draws an edge. It is not asked about an edge with a component or a template:
   * only the part that renders the edges knows the types, and it keeps those in SVG.
   *
   * @param edge - the edge with the default options filled in
   */
  abstract draws(edge: Edge): boolean;

  /**
   * Starts to draw on a canvas.
   *
   * @param canvas - an empty canvas below the SVG edges
   * @returns the renderer, or `null` when the browser cannot do it; every edge is SVG then
   */
  abstract create(canvas: HTMLCanvasElement): EdgeRenderer | null;

  /**
   * What draws the edges of a flow, to change it while the flow runs. A layer that has no choice leaves it out.
   *
   * @param edges - the edges of the flow, which stand for it
   * @returns `undefined` for a flow the layer does not know
   */
  choiceOf?(edges: EdgesState): EdgeRendererChoice | undefined;
}
