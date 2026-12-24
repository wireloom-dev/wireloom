import { Component, signal } from '@angular/core';
import { Wireloom, addEdge, type Connection } from '@wireloom/core';
import { edges, frame, nodes } from '../graph';

/** A flow of which everything is known before a browser sees it: the container, the nodes, the handles. */
@Component({
  selector: 'app-sized',
  imports: [Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [width]="frame.width"
        [height]="frame.height"
        fitView
        [fitViewOptions]="{ padding: '10%' }"
        (connect)="connect($event)"
      />
    </div>
  `,
})
export class Sized {
  protected readonly frame = frame;
  protected readonly nodes = signal(nodes());
  protected readonly edges = signal(edges());

  protected connect(connection: Connection): void {
    this.edges.update((edges) => addEdge(connection, edges));
  }
}
