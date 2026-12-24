import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';

/** A node with a handle on every side, all of type `source`. In the loose mode each takes both ends. */
@Component({
  selector: 'app-side-node',
  imports: [Handle],
  template: `
    <div>node {{ id() }}</div>
    <wl-handle type="source" id="left" position="left" />
    <wl-handle type="source" id="right" position="right" />
    <wl-handle type="source" id="top" position="top" />
    <wl-handle type="source" id="bottom" position="bottom" />
  `,
  styles: `
    :host {
      display: block;
      padding: 10px 15px;
      border: 1px solid #ddd;
    }
  `,
})
export class SideNode {
  readonly id = input.required<string>();
}
