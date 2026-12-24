import { Component, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap, MiniMapNodeTemplate } from '@wireloom/core/minimap';

/** The nodes of the minimap are drawn by a template, here as circles. Only what is in view is rendered. */
@Component({
  selector: 'app-custom-mini-map-node',
  imports: [Background, Controls, MiniMap, MiniMapNodeTemplate, Panel, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" onlyRenderVisibleElements>
      <wl-controls />
      <wl-background variant="lines" />
      <wl-minimap>
        <ng-template wlMiniMapNode let-x="x" let-y="y" let-width="width" let-height="height">
          <svg:circle
            [attr.cx]="x + width / 2"
            [attr.cy]="y + height / 2"
            [attr.r]="max(width, height) / 2"
            fill="#ffcc00"
          />
        </ng-template>
      </wl-minimap>
      <wl-panel position="top-left">
        <button type="button" (click)="add()">add node</button>
        <button type="button" (click)="toggle()">{{ hidden() ? 'show all nodes' : 'hide all nodes' }}</button>
      </wl-panel>
    </wire-loom>
  `,
})
export default class CustomMiniMapNode {
  protected readonly max = Math.max;
  protected readonly hidden = signal(false);
  protected readonly nodes = signal<Node[]>([
    { id: '1', data: { label: 'Node: 1' }, position: { x: 100, y: 100 } },
    { id: '2', data: { label: 'Node: 2' }, position: { x: 350, y: 250 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  protected add(): void {
    const id = String(this.nodes().length + 1);
    const position = { x: Math.random() * 800, y: Math.random() * 600 };
    this.nodes.update((nodes) => [...nodes, { id, data: { label: `Node: ${id}` }, position, hidden: this.hidden() }]);
  }

  protected toggle(): void {
    const hidden = !this.hidden();
    this.hidden.set(hidden);
    this.nodes.update((nodes) => nodes.map((node) => ({ ...node, hidden })));
    this.edges.update((edges) => edges.map((edge) => ({ ...edge, hidden })));
  }
}
