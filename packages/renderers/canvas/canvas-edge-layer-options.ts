/**
 * When nodes are too small to use and are drawn as plain rectangles.
 *
 * @example
 * ```ts
 * const levelOfDetail: NodeLevelOfDetail = { below: 0.4 };
 * ```
 */
export interface NodeLevelOfDetail {
  /** The zoom below which the nodes are rectangles. At this zoom and above they are real. */
  readonly below: number;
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
   * The size of the text of a label without a `fontSize` in its `labelStyle`, in pixels at a zoom of 1. A canvas does
   * not know the rules of a stylesheet, so give the size here if yours has another one.
   *
   * @default 10, as in `@wireloom/core/styles/style.css`
   */
  readonly labelFontSize?: number;
  /**
   * Draws the nodes as rectangles while they are too small to use, and hides their elements. A hidden node takes no
   * pointer and no keyboard focus. A selected node and the one with the focus stay as they are.
   *
   * @default nodes are always real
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
