import { Component } from '@angular/core';
import { Wireloom, addEdge, edgesState, nodesState, type Connection } from '@wireloom/core';

@Component({
  selector: 'app-controlled-editor',
  imports: [Wireloom],
  template: `
    <wire-loom
      controlled
      fitView
      [nodes]="nodes()"
      [edges]="edges()"
      (nodeChanges)="nodes.apply($event)"
      (edgeChanges)="edges.apply($event)"
      (connect)="link($event)"
    />
  `,
})
export class ControlledEditor {
  // A signal with `apply(changes)`. A store of your own does the same with `changeset.applyTo(nodes)`.
  protected readonly nodes = nodesState([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 0, y: 140 }, data: { label: 'B' } },
  ]);
  protected readonly edges = edgesState();

  protected link(connection: Connection): void {
    this.edges.update((edges) => addEdge(connection, edges));
  }
}
