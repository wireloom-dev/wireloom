import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import type { ResizeData } from './resize-data';

/** A single control that changes the width only, and keeps its size on screen when the view is zoomed out. */
@Component({
  selector: 'app-bottom-right-resizer',
  imports: [Handle, NodeResizeControl],
  template: `
    <wl-node-resize-control
      variant="handle"
      position="bottom-right"
      resizeDirection="horizontal"
      color="orange"
      [minWidth]="100"
      [maxWidth]="500"
      [autoScale]="false"
    />
    <wl-handle type="target" position="left" />
    <div>{{ data().label }}</div>
    <wl-handle type="source" position="right" />
  `,
})
export class BottomRightResizer {
  readonly data = input.required<ResizeData>();
}
