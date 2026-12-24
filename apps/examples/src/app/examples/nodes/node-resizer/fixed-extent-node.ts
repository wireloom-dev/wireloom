import { Component, computed, input } from '@angular/core';
import { Handle, ViewportPortal, type CoordinateExtent } from '@wireloom/core';
import { NodeResizer } from '@wireloom/core/node-resizer';
import type { ResizeData } from './resize-data';

export interface ExtentData extends ResizeData {
  readonly extent: CoordinateExtent;
}

/** A node that stays, also while it is resized, inside its `extent`, drawn behind it as a red area. */
@Component({
  selector: 'app-fixed-extent-node',
  imports: [Handle, NodeResizer, ViewportPortal],
  template: `
    <wl-node-resizer [minWidth]="100" [minHeight]="30" />
    <wl-handle type="target" position="left" />
    <div class="padded">{{ data().label }}</div>
    <wl-viewport-portal>
      <div
        class="extent"
        [style.transform]="area().transform"
        [style.width.px]="area().width"
        [style.height.px]="area().height"
      ></div>
    </wl-viewport-portal>
  `,
})
export class FixedExtentNode {
  readonly data = input.required<ExtentData>();

  protected readonly area = computed(() => {
    const [[left, top], [right, bottom]] = this.data().extent;
    return { transform: `translate(${String(left)}px, ${String(top)}px)`, width: right - left, height: bottom - top };
  });
}
