import { Component } from '@angular/core';
import { Handle } from '@wireloom/core';

@Component({
  selector: 'app-node-a',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <div class="lettered">A</div>
    <wl-handle type="source" position="right" />
  `,
})
export class NodeA {}

@Component({
  selector: 'app-node-b',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <div class="lettered">B</div>
    <wl-handle type="source" position="right" />
  `,
})
export class NodeB {}
