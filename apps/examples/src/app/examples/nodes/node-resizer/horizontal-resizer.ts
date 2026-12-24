import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import type { ResizeData } from './resize-data';

/** Controls on the left and the right only. */
@Component({
  selector: 'app-horizontal-resizer',
  imports: [Handle, NodeResizeControl],
  template: `
    <wl-node-resize-control
      color="red"
      position="left"
      [minWidth]="data().minWidth"
      [minHeight]="data().minHeight"
      [maxWidth]="data().maxWidth"
      [maxHeight]="data().maxHeight"
      [keepAspectRatio]="!!data().keepAspectRatio"
    />
    <wl-node-resize-control
      color="red"
      position="right"
      [minWidth]="data().minWidth"
      [minHeight]="data().minHeight"
      [maxWidth]="data().maxWidth"
      [maxHeight]="data().maxHeight"
      [keepAspectRatio]="!!data().keepAspectRatio"
    />
    <wl-handle type="target" position="top" />
    <div class="padded">{{ data().label }}</div>
    <wl-handle type="source" position="bottom" />
  `,
})
export class HorizontalResizer {
  readonly data = input.required<ResizeData>();
}
