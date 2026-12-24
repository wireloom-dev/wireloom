import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';
import { TransitionsNode } from './transitions-node';

@Component({
  selector: 'app-viewport-transitions',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="1"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      edgesReconnectable
      (reconnect)="reconnect($event)"
      fitView
    />
  `,
})
export default class ViewportTransitions extends GenericPage {
  protected readonly nodeTypes = { ViewportTransitionsNode: TransitionsNode };
  readonly nodes = signal<Node[]>([
    { id: 'transitions', type: 'ViewportTransitionsNode', data: {}, position: { x: 0, y: 0 } },
    { id: 'target', data: { label: 'target' }, position: { x: 1500, y: 1000 } },
  ]);
  readonly edges = signal<Edge[]>([]);
}
