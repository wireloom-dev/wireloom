import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/** `hidden` takes a node or an edge out of the picture without removing it from the arrays. */
@Component({
  selector: 'app-nodes-hidden',
  imports: [Controls, MiniMap, Panel, Wireloom],
  template: `
    <div class="nodes">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges">
        <wl-minimap />
        <wl-controls />
        <wl-panel position="top-left" class="sheet">
          <label>isHidden <input #box type="checkbox" [checked]="hidden()" (change)="hide(box.checked)" /></label>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../nodes.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Hidden {
  protected readonly hidden = signal(true);

  protected readonly nodes = signal<Node[]>(
    [
      { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
      { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
      { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
      { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
    ].map((node) => ({ ...node, hidden: true })),
  );
  protected readonly edges = signal<Edge[]>(
    [
      { id: 'e1-2', source: '1', target: '2' },
      { id: 'e1-3', source: '1', target: '3' },
      { id: 'e3-4', source: '3', target: '4' },
    ].map((edge) => ({ ...edge, hidden: true })),
  );

  protected hide(hidden: boolean): void {
    this.hidden.set(hidden);
    this.nodes.update((nodes) => nodes.map((node) => ({ ...node, hidden })));
    this.edges.update((edges) => edges.map((edge) => ({ ...edge, hidden })));
  }
}
