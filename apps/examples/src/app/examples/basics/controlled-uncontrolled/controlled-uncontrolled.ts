import { Component, ViewEncapsulation, signal } from '@angular/core';
import {
  Wireloom,
  Panel,
  addEdge,
  edgesState,
  injectFlow,
  nodesState,
  provideFlow,
  type Connection,
  type DefaultEdgeOptions,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';

/**
 * The controlled mode: the flow changes nothing itself. Every change, the ones of `injectFlow()` too, comes
 * to `(nodeChanges)` or `(edgeChanges)`, and the application applies it to its own signals. Untick the
 * box, and the changes are only counted: the flow stays as it is.
 */
@Component({
  selector: 'app-basics-controlled-uncontrolled',
  imports: [Background, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="basics">
      <wire-loom
        controlled
        fitView
        [nodes]="nodes()"
        [edges]="edges()"
        [defaultEdgeOptions]="edgeOptions"
        (nodeChanges)="apply() && nodes.apply($event)"
        (edgeChanges)="apply() && edges.apply($event)"
        (connect)="link($event)"
      >
        <wl-background variant="lines" />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="resetViewport()">reset transform</button>
          <button type="button" (click)="shuffle()">change pos</button>
          <button type="button" (click)="paintEdges()">red edges</button>
          <button type="button" (click)="showObject()">toObject</button>
        </wl-panel>
        <wl-panel position="top-left">
          <code class="readout">controlled [nodes]="nodes()" (nodeChanges)="nodes.apply($event)"</code>
          <label class="readout">
            <input #box type="checkbox" [checked]="apply()" (change)="apply.set(box.checked)" /> apply changes
          </label>
          <output class="readout">{{ message() }}</output>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ControlledUncontrolled {
  private readonly flow = injectFlow();

  protected readonly apply = signal(true);
  protected readonly message = signal('');
  protected readonly edgeOptions: DefaultEdgeOptions = { animated: true };
  protected readonly nodes = nodesState([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, className: 'light' },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, className: 'light' },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 }, className: 'light' },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, className: 'light' },
  ]);
  protected readonly edges = edgesState([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
  ]);

  protected link(connection: Connection): void {
    if (this.apply()) this.edges.update((edges) => addEdge(connection, edges));
  }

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
