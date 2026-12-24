import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';

/**
 * A flow that starts with nothing. `[(nodes)]` and `[(edges)]` keep the two signals up to date: a node you
 * add is one more item of the array, and a connection you draw is added to the edges.
 */
@Component({
  selector: 'app-basics-empty',
  imports: [Background, Controls, Panel, Wireloom],
  template: `
    <div class="basics">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        (init)="message.set('The flow is ready.')"
        (nodeClick)="message.set('clicked node ' + $event.node.id)"
        (nodeDragStop)="message.set('dropped node ' + $event.node.id)"
      >
        <wl-background variant="lines" />
        <wl-controls />
        <wl-panel position="top-left"><button type="button" (click)="add()">add node</button></wl-panel>
        <wl-panel position="top-right"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Empty {
  protected readonly nodes = signal<Node[]>([]);
  protected readonly edges = signal<Edge[]>([]);
  protected readonly message = signal('');

  protected add(): void {
    this.nodes.update((nodes) => {
      const id = String(nodes.length + 1);
      // Rows of four, so that each new node is in sight.
      const at = { x: 60 + (nodes.length % 4) * 180, y: 80 + Math.floor(nodes.length / 4) * 100 };
      return [...nodes, { id, data: { label: `Node: ${id}` }, position: at }];
    });
  }
}
