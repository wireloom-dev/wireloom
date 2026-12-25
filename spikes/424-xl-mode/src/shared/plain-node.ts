import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import type { Data } from './graph';

/** A node as an application writes it: a component with text and two handles. */
@Component({
  selector: 'app-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    {{ data().label }}<small>ready</small>
    <wl-handle type="source" position="bottom" />
  `,
})
export class PlainNode {
  readonly data = input.required<Data>();
}
