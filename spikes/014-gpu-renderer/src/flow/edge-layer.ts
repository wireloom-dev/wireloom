// The prototype of the contract proposed for WP-001 (docs/adr/proposed/WP-014-rendering-backends.md).
import type { EdgeScene } from './scene';

export interface FlowEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly type?: string;
  readonly label?: string;
  readonly animated?: boolean;
  readonly zIndex?: number;
  readonly selected?: boolean;
  readonly interactionWidth?: number;
}

/** The transform of the viewport, the pane size in CSS pixels and the device pixel ratio. */
export interface LayerView {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
}

export interface EdgeRenderer {
  setScene(scene: EdgeScene): void;
  /** The curves or styles of these edges changed; the number of segments of each did not. */
  update(edges: readonly number[]): void;
  draw(view: LayerView): void;
  destroy(): void;
}

/** One provider swaps the layer. Without one, every edge is SVG. */
export abstract class EdgeLayer {
  /** False keeps the edge in the SVG layer: a custom type, or anything this layer cannot paint. */
  abstract draws(edge: FlowEdge): boolean;
  /** Called in the browser only, after hydration. Null (no context) keeps everything in SVG. */
  abstract create(canvas: HTMLCanvasElement): EdgeRenderer | null;
}

const BUILT_IN = new Set(['bezier', 'straight', 'step']);

/** The default paint of the spike, RGBA bytes, little endian. A real layer reads CSS variables. */
export const STROKE = 0xffb7b1b1;
export const STROKE_SELECTED = 0xff555555;

/** The hybrid rule both GPU layers of the spike share. */
export const plainEdge = (edge: FlowEdge): boolean =>
  BUILT_IN.has(edge.type ?? 'bezier') && !edge.label && !edge.animated && !edge.zIndex;
