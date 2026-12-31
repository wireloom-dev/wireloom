// Public API of @wireloom/renderers/canvas.
export { injectEdgeRenderer, provideCanvasEdgeLayer } from './provide-canvas-edge-layer';
export type { CanvasEdgeLayerMessages, CanvasEdgeLayerOptions, NodeLevelOfDetail } from './canvas-edge-layer-options';

// For the other renderers of this package, and for nobody else: names with this letter may change at any time.
export { provideDrawnEdges as ɵprovideDrawnEdges } from './provide-canvas-edge-layer';
export { CanvasEdgeLayer as ɵCanvasEdgeLayer } from './canvas-edge-layer';
export {
  CanvasEdgeRenderer as ɵCanvasEdgeRenderer,
  isStraight as ɵisStraight,
  type RendererHost as ɵRendererHost,
} from './canvas-edge-renderer';
export type { CanvasFlow as ɵCanvasFlow } from './canvas-flow';
export { markerScale as ɵmarkerScale, placeMarker as ɵplaceMarker } from './marker-path';
export type { Appearance as ɵAppearance, MarkerLook as ɵMarkerLook } from './appearance';
