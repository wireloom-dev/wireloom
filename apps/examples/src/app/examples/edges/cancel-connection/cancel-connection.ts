import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';
import { CancelTimer } from './cancel-timer';

/** A connection that takes longer than five seconds is canceled by the application. */
@Component({
  selector: 'app-cancel-connection',
  imports: [Background, CancelTimer, MiniMap, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [maxZoom]="2">
      <wl-background />
      <wl-minimap />
      <app-cancel-timer />
    </wire-loom>
  `,
})
export default class CancelConnection {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 120 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 120 } },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'e1-2', source: '1', target: '2' }]);
}
