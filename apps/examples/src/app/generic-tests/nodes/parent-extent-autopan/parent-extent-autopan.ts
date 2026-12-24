import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';

@Component({
  selector: 'app-nodes-parent-extent-autopan',
  imports: [Wireloom],
  template: `
    <wire-loom id="1" [(nodes)]="nodes" [(edges)]="edges" edgesReconnectable (reconnect)="reconnect($event)" />
  `,
})
export default class NodesParentExtentAutopan extends GenericPage {
  readonly nodes = signal<Node[]>([
    { id: 'parent', type: 'group', position: { x: 80, y: 60 }, width: 320, height: 1000, data: {} },
    {
      id: 'child',
      parentId: 'parent',
      extent: 'parent',
      position: { x: 60, y: 50 },
      width: 80,
      height: 50,
      data: { label: 'child' },
    },
  ]);
  readonly edges = signal<Edge[]>([]);
}
