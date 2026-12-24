import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { BentLine } from './connection-line';

/**
 * A connection line that is a component, given as `connectionLineComponent`. The line appears after the pointer
 * has moved 25 pixels (`connectionDragThreshold`).
 */
@Component({
  selector: 'app-custom-connection-line',
  imports: [Background, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [connectionLineComponent]="line"
      [connectionDragThreshold]="25"
      fitView
      [fitViewOptions]="{ maxZoom: 1 }"
    >
      <wl-background variant="lines" />
    </wire-loom>
  `,
})
export default class CustomConnectionLine {
  protected readonly line = BentLine;
  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
