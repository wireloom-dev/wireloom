import { Component } from '@angular/core';
import { Handle, injectNodeContext, type Node } from '@wireloom/core';
import { NodeResizer } from '@wireloom/core/node-resizer';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

/** A node with a toolbar and a resizer, both shown always. */
@Component({
  selector: 'app-toolbar-node',
  imports: [Handle, NodeResizer, NodeToolbar],
  template: `
    <wl-node-resizer />
    <wl-node-toolbar [isVisible]="true">
      <button type="button">Copy</button>
    </wl-node-toolbar>
    <wl-handle type="target" position="left" />
    <div>{{ data().label }}</div>
    <wl-handle type="source" position="right" />
  `,
})
export class ToolbarNode {
  protected readonly data = injectNodeContext<Node<{ label: string }, 'tools'>>().data;
}
