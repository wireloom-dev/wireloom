import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import type { ResizeData } from './resize-data';

/** One `<wl-node-resize-control>` with an icon of its own. */
@Component({
  selector: 'app-custom-resizer',
  imports: [Handle, NodeResizeControl],
  template: `
    <wl-node-resize-control
      style="background: transparent; border: none"
      [minWidth]="data().minWidth"
      [minHeight]="data().minHeight"
      [maxWidth]="data().maxWidth"
      [maxHeight]="data().maxHeight"
      [keepAspectRatio]="!!data().keepAspectRatio"
    >
      <svg
        aria-hidden="true"
        width="8"
        height="8"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        style="position: absolute; right: 2px; bottom: 2px"
      >
        <path d="M16 20h4v-4M14 14l6 6M8 4H4v4M4 4l6 6" />
      </svg>
    </wl-node-resize-control>
    <wl-handle type="target" position="left" />
    <div>{{ data().label }}</div>
    <wl-handle type="source" position="right" />
  `,
})
export class CustomResizer {
  readonly data = input.required<ResizeData>();
}
