import { Component, signal } from '@angular/core';
import { Handle, WlNodeType, Wireloom, addEdge, type Connection, type Edge, type Node } from '@wireloom/core';
import { MiniMap } from '@wireloom/core/minimap';

@Component({
  selector: 'app-migrated',
  imports: [Handle, MiniMap, WlNodeType, Wireloom],
  // useNodesState, useEdgesState and the change handlers are two signals and `[( )]`.
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" (nodeClick)="opened.set($event.node.id)" fitView>
      <ng-template wlNodeType="note" [wlNodeTypeOf]="nodes()" let-node>
        <wl-handle type="target" position="top" />
        {{ node.data.text }}
        <wl-handle type="source" position="bottom" />
      </ng-template>
      <wl-minimap pannable zoomable />
    </wire-loom>
  `,
})
export class Migrated {
  // The same objects as in React Flow: a saved document loads as it is.
  protected readonly nodes = signal<Node<{ text: string }, 'note'>[]>([
    { id: 'a', type: 'note', position: { x: 0, y: 0 }, data: { text: 'Hello' } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
  protected readonly opened = signal('');

  // Only needed in controlled mode; with `[(edges)]` a connection becomes an edge by itself.
  protected link(connection: Connection): void {
    this.edges.update((edges) => addEdge(connection, edges));
  }
}
