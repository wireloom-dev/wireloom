import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type Edge, type Node, type XYPosition } from '@wireloom/core';
import { AnimatedEdge, easeLinear, injectNodeAnimation } from '@wireloom/plugins/animation';

const COLUMNS = 40;

/** The place of a node in the grid, or of the one opposite to it. */
const place = (index: number, count: number, turned: boolean): XYPosition => {
  const at = turned ? count - 1 - index : index;
  return { x: (at % COLUMNS) * 120, y: Math.floor(at / COLUMNS) * 80 };
};

const grid = (count: number): Node[] =>
  Array.from({ length: count }, (_, index) => ({
    id: String(index),
    position: place(index, count, false),
    width: 100,
    height: 40,
    data: { label: String(index) },
  }));

/** A thousand nodes on their way at once, and as many edges with a marker on request. */
@Component({
  selector: 'app-animate-large',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="animation-page">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" [minZoom]="0.02" fitView>
        <wl-panel position="top-left" class="buttons">
          <button type="button" (click)="show(1000)">1000 nodes</button>
          <button type="button" (click)="turn()">animate</button>
          <button type="button" (click)="connect()">animated edges</button>
          <output>{{ arrived() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../animation.css',
  encapsulation: ViewEncapsulation.None,
})
export default class AnimateLarge {
  private readonly flow = injectFlow();
  private readonly animation = injectNodeAnimation();
  private turned = false;

  protected readonly edgeTypes = { animated: AnimatedEdge };
  protected readonly arrived = signal('');
  protected readonly nodes = signal<Node[]>(grid(25));
  protected readonly edges = signal<Edge[]>([]);

  protected show(count: number): void {
    this.edges.set([]);
    this.nodes.set(grid(count));
    // With the next frame, when the new nodes are there.
    requestAnimationFrame(() => void this.flow.fitView());
  }

  protected async turn(): Promise<void> {
    this.turned = !this.turned;
    this.arrived.set('moving');
    const count = this.nodes().length;
    const targets = this.nodes().map(({ id }) => ({ id, position: place(Number(id), count, this.turned) }));
    const all = await this.animation.animateNodes(targets, { duration: 3000, ease: easeLinear });
    this.arrived.set(all ? 'arrived' : 'stopped');
  }

  protected connect(): void {
    const count = this.nodes().length;
    this.edges.set(
      Array.from({ length: count }, (_, index) => ({
        id: `e${String(index)}`,
        source: String(index),
        target: String((index + COLUMNS) % count),
        type: 'animated',
      })),
    );
  }
}
