import { NgTemplateOutlet } from '@angular/common';
import { Component, ViewEncapsulation, computed, input, type Signal, type TemplateRef } from '@angular/core';
import type { NodeOrigin, XYPosition } from '@wireloom/primitives';
import type { NodeSourceItem, NodeSourcePreviewContext } from './types';

/** What the preview shows, and where. */
export interface PreviewState {
  /** The point of the browser window the `position` of the new node would be at. */
  readonly at: XYPosition;
  readonly zoom: number;
  readonly origin: NodeOrigin;
  readonly over: boolean;
}

/**
 * The preview of a dragged item. It is a popover, so it is above everything and no scrolling or transformed panel
 * clips it, while its element stays where Angular has put it.
 *
 * @internal
 */
@Component({
  selector: 'wl-drag-preview',
  imports: [NgTemplateOutlet],
  encapsulation: ViewEncapsulation.None,
  host: {
    popover: 'manual',
    'aria-hidden': 'true',
    inert: '',
    style:
      'position: fixed; inset: auto; left: 0; top: 0; width: max-content; margin: 0; padding: 0; border: 0; background: none; color: inherit; overflow: visible; pointer-events: none; transform-origin: 0 0; z-index: 2147483647',
    '[style.transform]': 'transform()',
  },
  template: `@if (template(); as custom) {
      <ng-container [ngTemplateOutlet]="custom" [ngTemplateOutletContext]="context()" />
    } @else {
      <div
        style="padding: 10px; min-width: 130px; text-align: center; font-size: 12px; border: 1px solid #1a192b; border-radius: 3px; background: #fff; color: #222"
        [style.opacity]="state()().over ? 1 : 0.5"
      >
        {{ label() }}
      </div>
    }`,
})
export class DragPreview {
  readonly item = input.required<NodeSourceItem>();
  readonly template = input<TemplateRef<NodeSourcePreviewContext>>();
  readonly state = input.required<Signal<PreviewState>>();

  protected readonly label = computed(() => {
    const { data, type } = this.item();
    const label = data?.['label'];
    return typeof label === 'string' ? label : (type ?? 'Node');
  });
  protected readonly context = computed<NodeSourcePreviewContext>(() => ({
    $implicit: this.item(),
    over: this.state()().over,
  }));
  protected readonly transform = computed(() => {
    const { at, zoom, origin } = this.state()();
    return `translate(${String(at.x)}px, ${String(at.y)}px) scale(${String(zoom)}) translate(${String(-origin[0] * 100)}%, ${String(-origin[1] * 100)}%)`;
  });
}
