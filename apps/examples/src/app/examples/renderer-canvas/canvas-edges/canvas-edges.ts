import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { MarkerType, Panel, WlEdgeType, Wireloom, provideFlow, type Edge, type Node } from '@wireloom/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';

/** With its size and its handles a node is complete on the server, and so are its edges. */
const node = (id: string, x: number, y: number): Node => ({
  id,
  position: { x, y },
  width: 90,
  height: 36,
  handles: [
    { type: 'target', position: 'top', x: 42, y: -3, width: 6, height: 6 },
    { type: 'source', position: 'bottom', x: 42, y: 33, width: 6, height: 6 },
  ],
  data: { label: id },
});

const looks: readonly Partial<Edge>[] = [
  { label: 'bezier', markerEnd: { type: MarkerType.ArrowClosed } },
  { type: 'straight', label: 'straight', markerEnd: { type: MarkerType.Arrow } },
  { type: 'step', label: 'step', animated: true },
  { type: 'smoothstep', label: 'smooth step', style: { stroke: '#b0413e', strokeWidth: 2 } },
  { type: 'wave', label: 'a template' },
];

/** Every built-in look on the canvas, and an edge with a template that stays in SVG beside them. */
@Component({
  selector: 'app-canvas-edges',
  imports: [Panel, WlEdgeType, Wireloom],
  providers: [provideFlow(), provideCanvasEdgeLayer()],
  template: `
    <div class="canvas-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [forceColorMode]="colorMode()" edgesReconnectable fitView>
        <ng-template
          wlEdgeType="wave"
          [wlEdgeTypeOf]="edges()"
          let-x1="sourceX"
          let-y1="sourceY"
          let-x2="targetX"
          let-y2="targetY"
        >
          <svg:path
            fill="none"
            stroke="teal"
            stroke-width="3"
            [attr.d]="
              'M' +
              x1 +
              ',' +
              y1 +
              'q-60,' +
              (y2 - y1) / 4 +
              ' ' +
              (x2 - x1) / 2 +
              ',' +
              (y2 - y1) / 2 +
              'T' +
              x2 +
              ',' +
              y2
            "
          />
        </ng-template>
        <wl-panel position="top-left" class="buttons">
          <button type="button" (click)="turnLight()">light or dark</button>
          <output>selected: {{ selected() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../renderer-canvas.css',
  encapsulation: ViewEncapsulation.None,
})
export default class CanvasEdges {
  protected readonly colorMode = signal<'light' | 'dark'>('light');
  protected readonly nodes = signal<Node[]>(
    looks.flatMap((_, index) => [
      node(`from ${String(index + 1)}`, index * 140, 0),
      node(`to ${String(index + 1)}`, index * 140 + 40, 200),
    ]),
  );
  protected readonly edges = signal<Edge[]>(
    looks.map((look, index) => ({
      id: String(index + 1),
      source: `from ${String(index + 1)}`,
      target: `to ${String(index + 1)}`,
      ...look,
    })),
  );
  protected readonly selected = computed(
    () =>
      this.edges()
        .filter(({ selected }) => selected)
        .map(({ id }) => id)
        .join() || 'none',
  );

  protected turnLight(): void {
    this.colorMode.update((mode) => (mode === 'light' ? 'dark' : 'light'));
  }
}
