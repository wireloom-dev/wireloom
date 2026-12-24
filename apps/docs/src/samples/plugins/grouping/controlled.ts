import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type EdgeChangeset, type Node, type NodeChangeset } from '@wireloom/core';
import { WlGrouping, parentsFirst } from '@wireloom/plugins/grouping';

@Component({
  selector: 'app-controlled-groups',
  imports: [WlGrouping, Wireloom],
  template: `
    <wire-loom
      controlled
      wlGrouping
      [nodes]="nodes()"
      [edges]="edges()"
      (nodeChanges)="applyNodes($event)"
      (edgeChanges)="applyEdges($event)"
    />
  `,
})
export class ControlledGroups {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Drop me on the group' } },
    { id: 'team', type: 'group', position: { x: 0, y: 120 }, width: 220, height: 120, data: {} },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  protected applyNodes(changes: NodeChangeset): void {
    this.nodes.update((nodes) => parentsFirst(changes.applyTo(nodes)));
  }

  protected applyEdges(changes: EdgeChangeset): void {
    this.edges.update((edges) => changes.applyTo(edges));
  }
}
