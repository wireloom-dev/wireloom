import { Component, ViewEncapsulation, signal } from '@angular/core';
import { MarkerType, Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';

const columns = 20;
const count = 240;

/** Hundreds of nodes. Below a zoom of 0.5 they are pictures on the canvas, and their elements are not in the page. */
@Component({
  selector: 'app-canvas-level-of-detail',
  imports: [Panel, Wireloom],
  providers: [provideFlow(), provideCanvasEdgeLayer({ levelOfDetail: { below: 0.5 } })],
  template: `
    <div class="canvas-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [minZoom]="0.05">
        <wl-panel position="top-left" class="buttons">
          <button type="button" (click)="flow.fitView()">see all</button>
          <button type="button" (click)="flow.setViewport({ x: 0, y: 60, zoom: 1 })">come close</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../renderer-canvas.css',
  encapsulation: ViewEncapsulation.None,
})
export default class CanvasLevelOfDetail {
  protected readonly flow = injectFlow();
  protected readonly nodes = signal<Node[]>(
    Array.from({ length: count }, (_, index) => ({
      id: String(index),
      position: { x: (index % columns) * 160, y: Math.floor(index / columns) * 110 },
      width: 110,
      height: 36,
      data: { label: `node ${String(index)}` },
    })),
  );
  protected readonly edges = signal<Edge[]>(
    Array.from({ length: count - columns - 1 }, (_, index) => ({
      id: `e${String(index)}`,
      source: String(index),
      target: String(index + columns + ((index + 1) % columns === 0 ? 0 : 1)),
      markerEnd: { type: MarkerType.ArrowClosed },
    })),
  );
}
