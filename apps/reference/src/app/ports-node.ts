import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';

/** A node with two handles for each direction, all with ids. */
@Component({
  selector: 'app-ports-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" id="in-1" style="top: 25%" />
    <wl-handle type="target" position="left" id="in-2" style="top: 75%" />
    {{ data().label }}
    <wl-handle type="source" position="right" id="out-1" style="top: 25%" />
    <wl-handle type="source" position="right" id="out-2" style="top: 75%" />
  `,
  host: { class: 'fixture-node', style: 'display: block' },
})
export class PortsNode {
  readonly data = input.required<{ label: string }>();
}
