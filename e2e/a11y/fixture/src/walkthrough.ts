import { Component, computed, signal } from '@angular/core';
import { Wireloom, type Edge, type Node, type Viewport } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/** A small flow to walk with the keyboard. What it holds is written beside it, for the specs. */
@Component({
  selector: 'app-walkthrough',
  imports: [Controls, MiniMap, Wireloom],
  template: `
    <wire-loom id="walk" [(nodes)]="nodes" [(edges)]="edges" [(viewport)]="viewport" maxZoom="4">
      <wl-controls />
      <wl-minimap pannable zoomable />
    </wire-loom>
    <div data-testid="state" hidden [attr.data-state]="state()"></div>
  `,
  host: { style: 'display: block; height: 100vh' },
})
export class Walkthrough {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'input', data: { label: 'Alpha' }, position: { x: 0, y: 0 } },
    { id: 'b', data: { label: 'Beta' }, position: { x: 0, y: 120 } },
    { id: 'c', type: 'output', data: { label: 'Gamma' }, position: { x: 200, y: 240 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', source: 'a', target: 'b' },
    { id: 'b-c', source: 'b', target: 'c' },
  ]);
  protected readonly viewport = signal<Viewport>({ x: 200, y: 100, zoom: 1 });

  protected readonly state = computed(() =>
    JSON.stringify({
      nodes: this.nodes().map(({ id, position, selected, draggable }) => ({
        id,
        x: position.x,
        y: position.y,
        selected: selected === true,
        draggable: draggable ?? null,
      })),
      edges: this.edges().map(({ id, selected }) => ({ id, selected: selected === true })),
      zoom: this.viewport().zoom,
    }),
  );
}
