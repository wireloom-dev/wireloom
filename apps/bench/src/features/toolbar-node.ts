import { Component, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import type { BenchData } from '../shared/graph';

/** `BenchNode` with a toolbar that shows while the node is the selected one. */
@Component({
  selector: 'app-toolbar-node',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-node-toolbar><button type="button">Delete</button></wl-node-toolbar>
    <wl-handle type="target" position="top" />
    {{ data().label }}
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'bench-node', style: 'display: block' },
})
export class ToolbarNode {
  readonly data = input.required<BenchData>();
}
