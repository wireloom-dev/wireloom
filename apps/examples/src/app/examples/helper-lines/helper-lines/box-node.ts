import { Component, input } from '@angular/core';
import { NodeResizer } from '@wireloom/core/node-resizer';

/** A box that is resized from every side and corner while it is selected. */
@Component({
  selector: 'app-box-node',
  imports: [NodeResizer],
  template: `
    <wl-node-resizer [isVisible]="selected()" />
    {{ data().label }}
  `,
  host: { class: 'box' },
})
export class BoxNode {
  readonly data = input.required<{ label: string }>();
  readonly selected = input(false);
}
