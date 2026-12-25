import { Component, ElementRef, ViewEncapsulation, computed, inject, output } from '@angular/core';
import { ViewportState } from '../contracts';
import { translate } from '../utils/transform';

/**
 * What a renderer draws on. It is inside the element that has the transform of the viewport, below
 * the edges, and undoes that transform, so that one of its pixels is one of the screen.
 */
@Component({
  selector: 'canvas[wlEdgeCanvas]',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: {
    'aria-hidden': 'true',
    style: 'position: absolute; top: 0; left: 0; z-index: -1; transform-origin: 0 0; pointer-events: none',
    '[style.width.px]': 'size().width',
    '[style.height.px]': 'size().height',
    '[style.transform]': 'transform()',
    '(webglcontextlost)': 'contextLost.emit()',
  },
})
export class EdgeCanvas {
  private readonly viewport = inject(ViewportState);

  readonly element = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;

  /** The browser took the graphics context away. */
  readonly contextLost = output();

  protected readonly size = this.viewport.size;
  protected readonly transform = computed(() => {
    const { x, y, zoom } = this.viewport.viewport();
    return `scale(${String(1 / zoom)}) ${translate({ x: -x, y: -y })}`;
  });
}
