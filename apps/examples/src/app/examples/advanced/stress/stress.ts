import { Component, Injector, ViewEncapsulation, afterNextRender, inject, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { grid } from './grid';

const initial = grid(25, 25);

/**
 * 625 nodes and their edges. The buttons change many of them at once, or one of them many times, and say how
 * long a frame took. The measurements of the library are in its benchmarks, not here.
 */
@Component({
  selector: 'app-advanced-stress',
  imports: [Background, Controls, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="advanced">
      @if (mounted()) {
        <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges" [minZoom]="0.2">
          <wl-controls />
          <wl-background />
          <wl-panel position="top-right" class="buttons">
            <button type="button" (click)="select()">select node</button>
            <button type="button" (click)="move()">move a node for 20 frames</button>
            <button type="button" (click)="remount()">re-mount</button>
            <button type="button" (click)="scatter()">change pos</button>
            <button type="button" (click)="replace()">update elements</button>
            <button type="button" (click)="add()">add element</button>
          </wl-panel>
          <wl-panel position="top-left"
            ><output class="readout">{{ message() }}</output></wl-panel
          >
        </wire-loom>
      }
    </div>
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Stress {
  private readonly flow = injectFlow();
  private readonly injector = inject(Injector);

  protected readonly mounted = signal(true);
  protected readonly nodes = signal<Node[]>(initial.nodes);
  protected readonly edges = signal<Edge[]>(initial.edges);
  protected readonly message = signal('625 nodes');

  private random(): Node | undefined {
    const nodes = this.nodes();
    return nodes[Math.floor(Math.random() * nodes.length)];
  }

  protected select(): void {
    const node = this.random();
    if (node) this.flow.updateNode(node.id, { selected: true });
  }

  protected async move(): Promise<void> {
    const start = performance.now();
    for (let frame = 0; frame < 20; frame++) {
      this.flow.updateNode('18', ({ position }) => ({ position: { x: position.x - 5, y: position.y } }));
      await new Promise((done) => requestAnimationFrame(done));
    }
    this.message.set(`${((performance.now() - start) / 20).toFixed(1)} ms per frame`);
  }

  protected remount(): void {
    this.mounted.set(false);
    afterNextRender(
      () => {
        this.mounted.set(true);
      },
      { injector: this.injector },
    );
  }

  protected scatter(): void {
    this.flow.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, position: { x: Math.random() * 4000, y: Math.random() * 3000 } })),
    );
    void this.flow.fitView();
  }

  protected replace(): void {
    const size = Math.ceil(Math.random() * 10);
    const { nodes, edges } = grid(size, size);
    this.nodes.set(nodes);
    this.edges.set(edges);
    this.message.set(`${String(nodes.length)} nodes`);
  }

  protected add(): void {
    const id = String(this.nodes().length + 1);
    this.flow.addNodes({ id, position: { x: 0, y: 0 }, data: { label: `Node ${id}` } });
    this.message.set(`${id} nodes`);
  }
}
