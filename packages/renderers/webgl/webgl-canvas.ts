import { Component, TemplateRef, ViewEncapsulation, computed, viewChild, type ElementRef } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/primitives';

/**
 * The canvas for WebGL. It is behind the one of the flow, which has the labels, and undoes the transform of the
 * viewport as that one does, so that one of its pixels is one of the screen.
 *
 * The component is in no page. Its template is for the layer below the edges, where the outlet renders it.
 */
@Component({
  selector: 'wl-webgl-canvas',
  template: `
    <ng-template>
      <canvas
        #canvas
        aria-hidden="true"
        style="position: absolute; top: 0; left: 0; z-index: -1; transform-origin: 0 0; pointer-events: none"
        [style.width.px]="size().width"
        [style.height.px]="size().height"
        [style.transform]="transform()"
      ></canvas>
    </ng-template>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class WebglCanvas {
  private readonly viewport = injectFlowRuntime().viewport;
  protected readonly size = this.viewport.size;
  protected readonly transform = computed(() => {
    const { x, y, zoom } = this.viewport.viewport();
    return `scale(${String(1 / zoom)}) translate(${String(-x)}px, ${String(-y)}px)`;
  });

  /** What the layer below the edges shows. */
  readonly template = viewChild.required(TemplateRef);
  /** The canvas, once it is in the page. */
  readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
}
