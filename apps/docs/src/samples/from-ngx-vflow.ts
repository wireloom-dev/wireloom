import { Component, signal } from '@angular/core';
import { Handle, WlNodeType, Wireloom, type Edge, type Node } from '@wireloom/core';

@Component({
  selector: 'app-from-ngx-vflow',
  imports: [Handle, WlNodeType, Wireloom],
  // `*vNode` becomes `<ng-template wlNodeType>`, `vHandle` becomes `<wl-handle>`.
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView>
      <!-- wlNodeTypeOf types node, as vNodeOf types ctx. -->
      <ng-template wlNodeType="card" [wlNodeTypeOf]="nodes()" let-node>
        <wl-handle type="target" position="left" />
        {{ node.data.title }}
        <wl-handle type="source" position="right" />
      </ng-template>
    </wire-loom>
  `,
})
export class FromNgxVflow {
  // `point` becomes `position`; the node and its fields are plain values, not signals.
  protected readonly nodes = signal<Node<{ title: string }, 'card'>[]>([
    { id: 'a', type: 'card', position: { x: 0, y: 0 }, data: { title: 'A' } },
    { id: 'b', type: 'card', position: { x: 240, y: 0 }, data: { title: 'B' } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
}
