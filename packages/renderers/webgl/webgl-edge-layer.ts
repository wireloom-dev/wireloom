import {
  ɵCanvasEdgeLayer as CanvasEdgeLayer,
  type ɵCanvasEdgeRenderer as CanvasEdgeRenderer,
  type ɵCanvasFlow as CanvasFlow,
} from '@wireloom/renderers/canvas';
import type { EdgeRendererName } from '@wireloom/primitives';
import { EdgePicture } from './edge-picture';
import { WebglEdgeRenderer } from './webgl-edge-renderer';

/** Draws the edges as the canvas does, and their lines and markers with WebGL2 where the browser can. */
export class WebglEdgeLayer extends CanvasEdgeLayer {
  override readonly renderers: readonly EdgeRendererName[] = ['svg', 'canvas', 'webgl'];
  private readonly pictures = new WeakMap<CanvasFlow, EdgePicture>();

  /**
   * Begins the picture of a flow, before the first scene. The canvas for it comes later.
   *
   * @returns `undefined` when it has one: provided twice, for the application and for a component, a layer begins twice
   */
  begin(flow: CanvasFlow): EdgePicture | undefined {
    if (this.pictures.has(flow)) return undefined;
    const picture = new EdgePicture();
    this.pictures.set(flow, picture);
    return picture;
  }

  protected override rendererOf(
    flow: CanvasFlow,
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
  ): CanvasEdgeRenderer {
    return new WebglEdgeRenderer(canvas, context, flow, this.pictures.get(flow) ?? new EdgePicture());
  }
}
