import { InjectionToken, type Signal, type ViewContainerRef } from '@angular/core';
import type { EdgeLayer } from '../contracts';

/** A layer that draws, with the code that keeps its scene. */
export interface LayerSource {
  readonly layer: EdgeLayer;
  /**
   * Starts to draw in the flow of the injection context.
   *
   * @param offered - the edges, in the order they are painted
   * @param container - where the canvas goes
   * @returns the edges the canvas has, which are not in SVG
   */
  start(offered: Signal<readonly string[]>, container: ViewContainerRef): Signal<ReadonlySet<string>>;
}

/**
 * The layer of a renderer package. The nearest one wins; without one every edge is SVG. Only `provideEdgeLayer()`
 * provides it, so that an application without a layer does not ship the scene and the canvas.
 */
export const EDGE_LAYER: InjectionToken<LayerSource> = new InjectionToken<LayerSource>('wireloom edge layer');
