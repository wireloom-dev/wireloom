import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, addEdge, type Connection, type Edge, type Node, type NodeDragEvent } from '@wireloom/core';

/**
 * A regression page. The flow is `controlled` and no change is applied: the only thing that moves a node is
 * `(nodeDrag)`, which writes the position of the dragged node. It has to be a number every time.
 */
@Component({
  selector: 'app-nodes-broken-nodes',
  imports: [Panel, Wireloom],
  template: `
    <div class="nodes">
      <wire-loom controlled [nodes]="nodes()" [edges]="edges()" (connect)="link($event)" (nodeDrag)="move($event)">
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class BrokenNodes {
  protected readonly message = signal('');
  protected readonly nodes = signal<Node[]>([
    { id: '1a', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, className: 'light' },
    { id: '2a', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, className: 'light' },
    { id: '3a', data: { label: 'Node 3' }, position: { x: 400, y: 100 }, className: 'light' },
    { id: '4a', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, className: 'light' },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1a', target: '2a' },
    { id: 'e1-3', source: '1a', target: '3a' },
  ]);

  protected link(connection: Connection): void {
    this.edges.update((edges) => addEdge(connection, edges));
  }

  protected move({ node }: NodeDragEvent): void {
    const { x, y } = node.position;
    this.message.set(Number.isNaN(x) || Number.isNaN(y) ? 'received NaN' : `${x.toFixed(0)}, ${y.toFixed(0)}`);
    this.nodes.update((nodes) => nodes.map((item) => (item.id === node.id ? { ...item, position: { x, y } } : item)));
  }
}
