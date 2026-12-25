import {
  DestroyRef,
  EnvironmentInjector,
  Injector,
  afterNextRender,
  afterRenderEffect,
  createComponent,
  inject,
  untracked,
  type Provider,
} from '@angular/core';
import { EdgeLayer, injectFlowRuntime, provideFlowBehavior } from '@wireloom/primitives';
import { ɵprovideDrawnEdges as provideDrawnEdges, type CanvasEdgeLayerOptions } from '@wireloom/renderers/canvas';
import { WebglCanvas } from './webgl-canvas';
import { WebglEdgeLayer } from './webgl-edge-layer';

/** Puts the canvas for WebGL into a flow. It runs for every flow, also for one with another layer. */
function startWebgl(): void {
  const layer = inject(EdgeLayer);
  const { edges, portals } = injectFlowRuntime();
  const flow = layer instanceof WebglEdgeLayer && layer.flowOf(edges);
  const picture = flow && layer.begin(flow);
  if (!picture) return;
  const destroyRef = inject(DestroyRef);
  const elementInjector = inject(Injector);
  const environmentInjector = inject(EnvironmentInjector);
  // Never on the server, and not before the hydration is done.
  afterNextRender(() => {
    const parts = createComponent(WebglCanvas, { environmentInjector, elementInjector });
    const remove = portals.add('viewport-back', { template: parts.instance.template(), injector: elementInjector });
    // The component has no place in the page and so no effects.
    afterRenderEffect(
      (onCleanup) => {
        const canvas = parts.instance.canvas()?.nativeElement;
        if (canvas) onCleanup(untracked(() => picture.attach(canvas)));
      },
      { injector: elementInjector },
    );
    destroyRef.onDestroy(() => {
      remove();
      parts.destroy();
    });
  });
}

/**
 * Draws the edges on the graphics card with WebGL2 instead of in SVG, for graphs with tens of thousands of edges.
 * Everything else is as with `provideCanvasEdgeLayer()`, with the same options. Without WebGL2, and while the browser
 * has taken the graphics card away, the canvas draws the edges by itself; without a canvas they are SVG.
 *
 * @param options - as for the canvas: the size of labels, the level of detail and texts
 *
 * @example
 * ```ts
 * bootstrapApplication(App, { providers: [provideWebglEdgeLayer()] });
 * ```
 */
export function provideWebglEdgeLayer(options: CanvasEdgeLayerOptions = {}): Provider[] {
  return [provideDrawnEdges(() => new WebglEdgeLayer(options), options), provideFlowBehavior(startWebgl)];
}
