import { Component, ViewEncapsulation, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { WlPort } from '@wireloom/plugins/ports';

/** What a node takes and gives: a name and the type of the port. */
export interface ValueData {
  readonly label: string;
  readonly takes?: string;
  /** How many edges it takes, any number by default. */
  readonly max?: number;
  readonly gives?: string;
}

/** A node with a port on each side, as its data say. */
@Component({
  selector: 'app-value-node',
  imports: [Handle, WlPort],
  template: `
    @if (data().takes; as type) {
      <wl-handle type="target" position="left" [wlPort]="type" [portMax]="data().max" />
    }
    {{ data().label }}
    @if (data().gives; as type) {
      <wl-handle type="source" position="right" [wlPort]="type" />
    }
  `,
  host: { class: 'value' },
  encapsulation: ViewEncapsulation.None,
})
export class ValueNode {
  readonly data = input.required<ValueData>();
}
