import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  Wireloom,
  Panel,
  injectFlow,
  provideFlow,
  type DefaultEdgeOptions,
  type Edge,
  type Node,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';

/**
 * The default mode: `[defaultNodes]` and `[defaultEdges]` are read once, and the flow keeps the state from
 * then on. The buttons change it through `injectFlow()`.
 */
@Component({
  selector: 'app-basics-default-nodes',
  imports: [Background, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="basics">
      <wire-loom fitView [defaultNodes]="initialNodes" [defaultEdges]="initialEdges" [defaultEdgeOptions]="edgeOptions">
        <wl-background variant="lines" />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="resetViewport()">reset transform</button>
          <button type="button" (click)="shuffle()">change pos</button>
          <button type="button" (click)="paintEdges()">red edges</button>
          <button type="button" (click)="showObject()">toObject</button>
        </wl-panel>
        <wl-panel position="top-left">
          <code class="readout">[defaultNodes]="initialNodes"</code>
          <output class="readout">{{ message() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DefaultNodes {
  private readonly flow = injectFlow();

  protected readonly message = signal('');
  protected readonly edgeOptions: DefaultEdgeOptions = { animated: true };
  protected readonly initialNodes: Node[] = [
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, className: 'light' },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, className: 'light' },
    { id: '3', type: 'output', data: { label: 'Node 3' }, position: { x: 400, y: 100 }, className: 'light' },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, className: 'light' },
  ];
  protected readonly initialEdges: Edge[] = [
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
  ];

  protected resetViewport(): void {
    void this.flow.setViewport({ x: 0, y: 0, zoom: 1 });
  }

  protected shuffle(): void {
    this.flow.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, position: { x: Math.random() * 400, y: Math.random() * 400 } })),
    );
  }

  protected paintEdges(): void {
    this.flow.setEdges((edges) => edges.map((edge) => ({ ...edge, style: { stroke: '#ff5050' } })));
  }

  protected showObject(): void {
    const { nodes, edges } = this.flow.toObject();
    this.message.set(`${String(nodes.length)} nodes, ${String(edges.length)} edges`);
  }
}
