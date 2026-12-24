import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';

/** A flow that says no size at all: only a browser can show it. */
@Component({
  selector: 'app-measured',
  imports: [Wireloom],
  template: `<div class="frame"><wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView /></div>`,
})
export class Measured {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Short' } },
    { id: 'b', position: { x: 200, y: 120 }, data: { label: 'A label that takes more than one line of the node' } },
    { id: 'c', type: 'output', position: { x: 0, y: 260 }, data: { label: 'End' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b' },
    { id: 'b-c', source: 'b', target: 'c', label: 'label' },
  ]);
}
