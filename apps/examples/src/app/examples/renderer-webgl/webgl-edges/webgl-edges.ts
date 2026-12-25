import { Component, Directive, ViewEncapsulation, computed, model, signal } from '@angular/core';
import { MarkerType, Wireloom, provideFlow, type Edge, type Node } from '@wireloom/core';
import { provideCanvasEdgeLayer } from '@wireloom/renderers/canvas';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';

const COLUMNS = 12;
const ROWS = 10;

/** With its size and its handles a node is complete on the server, and so are its edges. */
const nodes = Array.from({ length: COLUMNS * ROWS }, (_, index): Node => ({
  id: String(index),
  position: { x: (index % COLUMNS) * 160, y: Math.floor(index / COLUMNS) * 130 },
  width: 70,
  height: 32,
  handles: [
    { type: 'target', position: 'top', x: 32, y: -3, width: 6, height: 6 },
    { type: 'source', position: 'bottom', x: 32, y: 29, width: 6, height: 6 },
  ],
  data: { label: String(index) },
}));

const looks: readonly Partial<Edge>[] = [
  { markerEnd: { type: MarkerType.ArrowClosed } },
  { type: 'smoothstep', style: { stroke: '#b0413e' } },
  { type: 'straight', style: { strokeDasharray: '6 3' } },
  { type: 'step', animated: true },
  { type: 'simplebezier', style: { stroke: 'teal', strokeWidth: 2 }, markerEnd: { type: MarkerType.Arrow } },
];

/** As many edges as asked for, the same ones each time. Edge 0 goes straight down, with nothing beside it. */
function edgesOf(count: number): Edge[] {
  let seed = 11;
  const random = (below: number): number => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % below;
  };
  const near = (place: number, size: number): number => Math.min(size - 1, Math.max(0, place - 2 + random(5)));
  return Array.from({ length: count }, (_, index): Edge => {
    if (index === 0) return { id: '0', source: '0', target: String(COLUMNS), type: 'straight' };
    // The first column is for that one alone.
    const column = 2 + random(COLUMNS - 2);
    const row = random(ROWS);
    const target = near(row, ROWS) * COLUMNS + Math.max(2, near(column, COLUMNS));
    return {
      id: String(index),
      source: String(row * COLUMNS + column),
      target: String(target),
      ...looks[index % looks.length],
    };
  });
}

@Directive({ selector: '[appCanvasLayer]', providers: [provideCanvasEdgeLayer()] })
export class CanvasLayer {}

@Directive({ selector: '[appWebglLayer]', providers: [provideWebglEdgeLayer()] })
export class WebglLayer {}

/** The flow. What draws its edges is what the element around it, or its own one, provides. */
@Component({
  selector: 'app-graph',
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" minZoom="0.1" fitView />`,
  encapsulation: ViewEncapsulation.None,
})
export class Graph {
  readonly nodes = model.required<Node[]>();
  readonly edges = model.required<Edge[]>();
}

/** The same graph in SVG, on a canvas and with WebGL, to feel the difference with more and more edges. */
@Component({
  selector: 'app-webgl-edges',
  imports: [CanvasLayer, Graph, WebglLayer],
  template: `
    <div class="webgl-page">
      <form class="choice">
        <label>
          Edges are drawn with
          <select #select (change)="layer.set(select.value)">
            @for (name of layers; track name) {
              <option [value]="name" [selected]="name === layer()">{{ name }}</option>
            }
          </select>
        </label>
        <label>
          Number of edges
          <select #number (change)="edges.set(edgesOf(+number.value))">
            @for (count of counts; track count) {
              <option [value]="count">{{ count }}</option>
            }
          </select>
        </label>
        <output>selected: {{ selected() }}</output>
      </form>
      @switch (layer()) {
        @case ('SVG') {
          <app-graph [(nodes)]="nodes" [(edges)]="edges" />
        }
        @case ('a canvas') {
          <app-graph appCanvasLayer [(nodes)]="nodes" [(edges)]="edges" />
        }
        @default {
          <app-graph appWebglLayer [(nodes)]="nodes" [(edges)]="edges" />
        }
      }
    </div>
  `,
  styleUrl: '../renderer-webgl.css',
  encapsulation: ViewEncapsulation.None,
})
export default class WebglEdges {
  protected readonly layers = ['SVG', 'a canvas', 'WebGL'];
  protected readonly counts = [200, 2_000, 20_000];
  protected readonly edgesOf = edgesOf;
  protected readonly layer = signal('WebGL');
  protected readonly nodes = signal(nodes);
  protected readonly edges = signal(edgesOf(200));
  protected readonly selected = computed(
    () =>
      this.edges()
        .filter(({ selected }) => selected)
        .map(({ id }) => id)
        .join() || 'none',
  );
}
