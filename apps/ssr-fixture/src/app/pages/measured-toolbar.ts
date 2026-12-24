import { Component, signal } from '@angular/core';
import { Handle, Wireloom, injectNodeContext, type Node } from '@wireloom/core';
import { NodeToolbar } from '@wireloom/core/node-toolbar';

/** A node with a toolbar that is there always. */
@Component({
  selector: 'app-tooled',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-node-toolbar [isVisible]="true"
      ><b>Tool of {{ node.id() }}</b></wl-node-toolbar
    >
    <wl-handle type="source" position="right" />
    Node {{ node.id() }}
  `,
  host: { class: 'card' },
})
class TooledNode {
  protected readonly node = injectNodeContext();
}

/** Toolbars of nodes that say no size, so nobody knows where they belong before a browser has measured. */
@Component({
  selector: 'app-measured-toolbar',
  imports: [Wireloom],
  template: ` <div class="frame"><wire-loom [(nodes)]="nodes" [nodeTypes]="{ tooled: TooledNode }" fitView /></div> `,
})
export class MeasuredToolbar {
  protected readonly TooledNode = TooledNode;
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'tooled', position: { x: 0, y: 60 }, data: {} },
    { id: 'b', type: 'tooled', position: { x: 200, y: 160 }, data: {} },
  ]);
}
