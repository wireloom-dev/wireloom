import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';
import { IntersectionOriginNode } from './intersection-origin-node';

@Component({
  selector: 'app-nodes-intersection-origin',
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
      [nodeOrigin]="[0.5, 0.5]"
    />
  `,
})
export default class NodesIntersectionOrigin extends GenericPage {
  protected readonly nodeTypes = { intersectionOrigin: IntersectionOriginNode };
  readonly nodes = signal<Node[]>([
    { id: 'root', position: { x: 100, y: 100 }, width: 100, height: 100, data: { label: 'root' } },
    {
      id: 'own-origin',
      position: { x: 300, y: 300 },
      width: 100,
      height: 100,
      origin: [0, 0],
      data: { label: 'own origin' },
    },
    { id: 'parent', position: { x: 500, y: 500 }, width: 200, height: 200, data: { label: 'parent' } },
    {
      id: 'child',
      parentId: 'parent',
      position: { x: 50, y: 50 },
      width: 50,
      height: 50,
      data: { label: 'child' },
    },
    { id: 'probe', type: 'intersectionOrigin', position: { x: 0, y: 700 }, width: 300, data: {} },
  ]);
  readonly edges = signal<Edge[]>([]);
}
