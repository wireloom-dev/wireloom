import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type Node, type NodeEvent } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';
import { initialEdges, initialNodes } from './graph';

/**
 * The hook `useReactFlow()` is `injectFlow()`: the instance reads and writes the flow and moves its viewport.
 * The page provides the flow with `provideFlow()`, so it can inject it itself. Click the pane to add a node
 * there, click a node to centre it.
 */
@Component({
  selector: 'app-composition-use-react-flow',
  imports: [Background, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="composition">
      <wire-loom
        fitView
        [fitViewOptions]="{ padding: { top: '40px', bottom: '170px', x: '30px' } }"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [maxZoom]="unlimited"
        (init)="link()"
        (nodeClick)="centre($event)"
        (paneClick)="addAt($event)"
      >
        <wl-minimap />
        <wl-background />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="zoomIn()">zoomIn</button>
          <button type="button" (click)="zoomOut()">zoomOut</button>
          <button type="button" (click)="fit()">fitView default</button>
          <button type="button" (click)="fitLinear()">fitView linear</button>
          <button type="button" (click)="add()">add node</button>
          <button type="button" (click)="reset()">reset nodes</button>
          <button type="button" (click)="count()">useNodes</button>
          <button type="button" (click)="deleteSelected()">deleteSelectedElements</button>
          <button type="button" (click)="deleteSome()">deleteSomeElements</button>
          <button type="button" (click)="replace()">setNodes</button>
          <button type="button" (click)="rename()">updateNode</button>
        </wl-panel>
        <wl-panel position="bottom-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseReactFlow {
  private readonly flow = injectFlow();
  private added = 0;

  protected readonly unlimited = Number.POSITIVE_INFINITY;
  protected readonly nodes = signal<Node[]>(initialNodes);
  protected readonly edges = signal<Edge[]>(initialEdges);
  protected readonly message = signal('');

  protected link(): void {
    this.flow.addEdges({ id: 'e3-4', source: '3', target: '4' });
  }

  protected async centre({ node }: NodeEvent): Promise<void> {
    await this.flow.setCenter(node.position.x, node.position.y, { zoom: 1, duration: 1200 });
    this.message.set(`centred on node ${node.id}`);
  }

  protected addAt(event: MouseEvent): void {
    const position = this.flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    this.create(position, `${position.x.toFixed(0)} / ${position.y.toFixed(0)}`);
  }

  protected add(): void {
    this.create({ x: Math.random() * 500, y: Math.random() * 500 }, 'New Node');
  }

  private create(position: Node['position'], label: string): void {
    this.flow.addNodes({ id: `added-${String(++this.added)}`, position, data: { label } });
  }

  protected async zoomIn(): Promise<void> {
    await this.flow.zoomIn({ duration: 1200 });
    this.message.set('zoomed in');
  }

  protected zoomOut(): void {
    void this.flow.zoomOut({ duration: 0 });
  }

  protected async fit(): Promise<void> {
    await this.flow.fitView({ duration: 1200, padding: 0.3 });
    this.message.set('view fitted');
  }

  protected async fitLinear(): Promise<void> {
    await this.flow.fitView({ duration: 1200, padding: 0.3, ease: (t) => t });
    this.message.set('view fitted');
  }

  protected reset(): void {
    this.flow.setNodes(initialNodes);
  }

  protected count(): void {
    this.message.set(`${String(this.flow.getNodes().length)} nodes, ${String(this.flow.getEdges().length)} edges`);
  }

  protected deleteSelected(): void {
    void this.flow.deleteElements({
      nodes: this.flow.getNodes().filter((node) => node.selected),
      edges: this.flow.getEdges().filter((edge) => edge.selected),
    });
  }

  protected deleteSome(): void {
    void this.flow.deleteElements({ nodes: [{ id: '2' }], edges: [{ id: 'e1-3' }] });
  }

  protected replace(): void {
    this.flow.setNodes([
      { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Node a' } },
      { id: 'b', position: { x: 0, y: 150 }, data: { label: 'Node b' } },
    ]);
    this.flow.setEdges([{ id: 'a-b', source: 'a', target: 'b' }]);
    void this.flow.fitView();
  }

  protected rename(): void {
    this.flow.updateNodeData('1', { label: 'update' });
    this.flow.updateNodeData('2', { label: 'update' });
  }
}
