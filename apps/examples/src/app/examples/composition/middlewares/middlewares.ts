import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { RestrictExtent } from './restrict-extent';

const a: Node = { id: 'a', data: { label: 'A' }, position: { x: 250, y: 5 } };
const b: Node = { id: 'b', data: { label: 'B' }, position: { x: 100, y: 100 } };
const c: Node = { id: 'c', data: { label: 'C' }, position: { x: 400, y: 100 } };

/**
 * The experimental middlewares of React Flow are `injectChangeInterceptor()`. Each box keeps the nodes inside a
 * range, whether they are dragged or written by the buttons.
 */
@Component({
  selector: 'app-composition-middlewares',
  imports: [Background, Controls, MiniMap, Panel, RestrictExtent, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="composition">
      <wire-loom
        fitView
        [fitViewOptions]="{ padding: { top: '40px', bottom: '170px', x: '30px' } }"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [minZoom]="0.2"
        [maxZoom]="4"
      >
        <wl-panel position="top-left" class="sheet">
          <app-restrict-extent label="Restrict X" [minX]="0" [maxX]="500" />
          <app-restrict-extent label="Restrict Y" [minY]="-100" [maxY]="500" />
        </wl-panel>
        <wl-background variant="dots" />
        <wl-minimap />
        <wl-controls />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="set()">queue multiple setNodes calls</button>
          <button type="button" (click)="update()">queue multiple updateNode calls</button>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Middlewares {
  private readonly flow = injectFlow();

  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ]);

  protected set(): void {
    this.flow.transact(() => {
      // The edges of the start go with their nodes.
      this.flow.setEdges([]);
      this.flow.setNodes([a]);
      this.flow.addNodes([b, c]);
      this.flow.updateNode('a', ({ position }) => ({ position: { x: position.x + 2000, y: position.y + 20 } }));
    });
  }

  protected update(): void {
    this.flow.transact(() => {
      this.set();
      for (const id of ['a', 'b', 'c']) {
        this.flow.updateNode(id, ({ position }) => ({ position: { x: position.x + 20, y: position.y + 20 } }));
        this.flow.updateNodeData(id, { label: `${id.toUpperCase()} updated` });
      }
    });
  }
}
