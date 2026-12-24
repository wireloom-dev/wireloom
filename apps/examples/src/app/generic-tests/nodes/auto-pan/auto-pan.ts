import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';

@Component({
  selector: 'app-nodes-auto-pan',
  imports: [Wireloom],
  template: `
    <wire-loom id="1" [(nodes)]="nodes" [(edges)]="edges" edgesReconnectable (reconnect)="reconnect($event)" />
  `,
})
export default class NodesAutoPan extends GenericPage {
  readonly nodes = signal<Node[]>([
    { id: 'dragged', position: { x: 100, y: 100 }, data: { label: 'Drag and delete' } },
    { id: 'remaining', position: { x: 350, y: 250 }, data: { label: 'Remaining node' } },
  ]);
  readonly edges = signal<Edge[]>([]);
}
