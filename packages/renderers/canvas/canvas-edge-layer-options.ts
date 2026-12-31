import type { Node } from '@wireloom/kernel';
import type { EdgeRendererName } from '@wireloom/primitives';

/**
 * When nodes are too small to use and are drawn as plain pictures: a rectangle with a label.
 *
 * @example
 * ```ts
 * const levelOfDetail: NodeLevelOfDetail = { below: 0.4 };
 * ```
 */
export interface NodeLevelOfDetail {
  /** The zoom below which the nodes are pictures. At this zoom and above they have their elements. */
  readonly below: number;
  /**
   * The text on the picture of a node, `undefined` for none. It is asked for again when the node changes, and is
   * left out below a zoom of 0.25, where nobody can read it.
   *
   * @default the `label` in the data of the node, if it is a string
   */
  readonly label?: (node: Node) => string | undefined;
}

/**
 * What `provideCanvasEdgeLayer()` takes.
 *
 * @example
 * ```ts
 * const options: CanvasEdgeLayerOptions = { labelFontSize: 12, levelOfDetail: { below: 0.4 } };
 * ```
 */
export interface CanvasEdgeLayerOptions {
  /**
   * What draws the edges at first. `injectEdgeRenderer()` changes it while the flow runs.
   *
   * @default the fastest one: `'webgl'` with `provideWebglEdgeLayer()`, else `'canvas'`
   */
  readonly renderer?: EdgeRendererName;
  /**
   * The size of the text of a label without a `fontSize` in its `labelStyle`, in pixels at a zoom of 1. A canvas does
   * not know the rules of a stylesheet, so give the size here if yours has another one.
   *
   * @default 10, as in `@wireloom/core/styles/style.css`
   */
  readonly labelFontSize?: number;
  /**
   * Draws the nodes as pictures while they are too small to use, and takes their elements out of the page. This makes
   * thousands of nodes in view fast, and has a price: screen readers, the `Tab` key and the search of the browser do
   * not find these nodes, and they take no pointer. Up to 100 selected nodes, the one with the focus, dragged nodes
   * and the ends of a connection in progress keep their elements.
   *
   * @default nodes always have their elements
   */
  readonly levelOfDetail?: NodeLevelOfDetail;
  /** Replaces the texts for assistive technology. */
  readonly messages?: Partial<CanvasEdgeLayerMessages>;
}

/**
 * The texts of the tab stop in front of the edges on the canvas. What is said about a single edge comes from
 * `ariaLabelConfig` and from the edge.
 *
 * @example
 * ```ts
 * const messages: Partial<CanvasEdgeLayerMessages> = { edges: (count) => `${count} Kanten` };
 * ```
 */
export interface CanvasEdgeLayerMessages {
  /**
   * The name of the tab stop.
   *
   * @param count - how many edges the keyboard can reach there
   */
  readonly edges: (count: number) => string;
  /** How to reach a single edge. */
  readonly instructions: string;
}

/** English. */
export const defaultMessages: CanvasEdgeLayerMessages = {
  edges: (count) => (count === 1 ? '1 edge' : `${String(count)} edges`),
  instructions: 'Use the arrow keys to go from edge to edge, and escape to come back.',
};
