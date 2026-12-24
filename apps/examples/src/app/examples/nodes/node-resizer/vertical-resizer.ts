import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import type { ResizeData } from './resize-data';

/** Controls on the top and the bottom only. */
@Component({
  selector: 'app-vertical-resizer',
  imports: [Handle, NodeResizeControl],
  template: `
    <wl-node-resize-control
      color="red"
      position="top"
      [minWidth]="data().minWidth"
      [minHeight]="data().minHeight"
      [maxWidth]="data().maxWidth"
      [maxHeight]="data().maxHeight"
      [keepAspectRatio]="!!data().keepAspectRatio"
    />
    <wl-node-resize-control
      color="red"
      position="bottom"
      [minWidth]="data().minWidth"
      [minHeight]="data().minHeight"
      [maxWidth]="data().maxWidth"
      [maxHeight]="data().maxHeight"
      [keepAspectRatio]="!!data().keepAspectRatio"
    />
    <wl-handle type="target" position="left" />
    <div class="padded">{{ data().label }}</div>
    <wl-handle type="source" position="right" />
  `,
})
export class VerticalResizer {
  readonly data = input.required<ResizeData>();
}
