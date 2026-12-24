import { Component, input } from '@angular/core';
import { Handle, injectKeyPress } from '@wireloom/core';
import { NodeResizer } from '@wireloom/core/node-resizer';
import type { ResizeData } from './resize-data';

/** `<wl-node-resizer>`: eight controls around a selected node. Hold `k` to keep the aspect ratio. */
@Component({
  selector: 'app-default-resizer',
  imports: [Handle, NodeResizer],
  template: `
    <wl-node-resizer
      [isVisible]="selected()"
      [minWidth]="data().minWidth"
      [minHeight]="data().minHeight"
      [maxWidth]="data().maxWidth"
      [maxHeight]="data().maxHeight"
      [keepAspectRatio]="keyPressed() || !!data().keepAspectRatio"
    />
    <wl-handle type="target" position="left" />
    <div>{{ data().label }}</div>
    <wl-handle type="source" position="right" />
  `,
})
export class DefaultResizer {
  readonly data = input.required<ResizeData>();
  readonly selected = input(false);

  protected readonly keyPressed = injectKeyPress('k');
}
