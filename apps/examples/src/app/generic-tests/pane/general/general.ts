import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { GenericPage } from '../../generic-page';

@Component({
  selector: 'app-pane-general',
  imports: [Wireloom],
  template: `
    <wire-loom
      id="1"
      [(nodes)]="nodes"
      [(edges)]="edges"
      edgesReconnectable
      (reconnect)="reconnect($event)"
      minZoom="0.25"
      maxZoom="4"
      fitView
    />
  `,
})
export default class PaneGeneral extends GenericPage {
  readonly nodes = signal<Node[]>([
    { id: '1', data: { label: '1' }, position: { x: 0, y: 0 }, type: 'input' },
    { id: '2', data: { label: '2' }, position: { x: -100, y: 100 } },
    { id: '3', data: { label: '3' }, position: { x: 100, y: 100 } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'first-edge', source: '1', target: '2' },
    { id: 'second-edge', source: '1', target: '3' },
  ]);
}
