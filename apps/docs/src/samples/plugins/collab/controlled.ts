import { Component, signal } from '@angular/core';
import { WlCollab } from '@wireloom/collab';
import { Wireloom, type Edge, type EdgeChangeset, type Node, type NodeChangeset } from '@wireloom/core';
import { Doc } from 'yjs';

@Component({
  selector: 'app-controlled-shared-editor',
  imports: [WlCollab, Wireloom],
  template: `
    <wire-loom
      #collab="wlCollab"
      controlled
      [wlCollab]="doc"
      [nodes]="nodes()"
      [edges]="edges()"
      (nodeChanges)="applyNodes($event); collab.publish()"
      (edgeChanges)="applyEdges($event); collab.publish()"
    />
  `,
})
export class ControlledSharedEditor {
  protected readonly doc = new Doc();
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: {} }]);
  protected readonly edges = signal<Edge[]>([]);

  protected applyNodes(changes: NodeChangeset): void {
    this.nodes.set(changes.applyTo(this.nodes()));
  }

  protected applyEdges(changes: EdgeChangeset): void {
    this.edges.set(changes.applyTo(this.edges()));
  }
}
