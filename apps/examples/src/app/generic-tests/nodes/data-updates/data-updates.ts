import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';
import { DataUpdatesNode } from './data-updates-node';

@Component({
  selector: 'app-nodes-data-updates',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="1"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      edgesReconnectable
      (reconnect)="reconnect($event)"
    />
  `,
})
export default class NodesDataUpdates extends GenericPage {
  protected readonly nodeTypes = { dataUpdates: DataUpdatesNode };
  readonly nodes = signal<Node[]>([
    {
      id: 'probe',
      type: 'dataUpdates',
      data: {},
      position: { x: 0, y: 0 },
      selectable: false,
      draggable: false,
      style: { pointerEvents: 'all' },
    },
    { id: 'a', data: { value: 'initial' }, position: { x: 0, y: 150 } },
    { id: 'b', data: {}, position: { x: 200, y: 150 } },
  ]);
  readonly edges = signal<Edge[]>([]);
}
