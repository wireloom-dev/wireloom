import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';
import { ConnectionUpdatesNode } from './connection-updates-node';

@Component({
  selector: 'app-nodes-connection-updates',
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
export default class NodesConnectionUpdates extends GenericPage {
  protected readonly nodeTypes = { connectionUpdates: ConnectionUpdatesNode };
  readonly nodes = signal<Node[]>([
    {
      id: 'probe',
      type: 'connectionUpdates',
      data: {},
      position: { x: 0, y: 0 },
      selectable: false,
      draggable: false,
      style: { pointerEvents: 'all' },
    },
    { id: 'a', data: {}, position: { x: 0, y: 150 } },
    { id: 'b', data: {}, position: { x: 200, y: 150 } },
    { id: 'c', data: {}, position: { x: 400, y: 150 } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}
