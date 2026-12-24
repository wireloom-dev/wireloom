import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, injectFlow, provideFlow, type Edge, type FitViewOptions, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/**
 * The first flow: it keeps its own nodes and edges (`[defaultNodes]`), and the buttons change them
 * through the flow instance of `injectFlow()`. `provideFlow()` lets this component ask for the instance of
 * the flow in its own template.
 */
@Component({
  selector: 'app-basics-basic',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <div class="basics">
      <wire-loom
        fitView
        [style.display]="hidden() ? 'none' : null"
        [defaultNodes]="initialNodes"
        [defaultEdges]="initialEdges"
        [fitViewOptions]="fitViewOptions"
        [minZoom]="0.2"
        [maxZoom]="4"
        [nodeDragThreshold]="0"
        [selectNodesOnDrag]="false"
        [elevateNodesOnSelect]="false"
        elevateEdgesOnSelect
        autoPanOnSelection
        (nodeClick)="say('clicked node ' + $event.node.id)"
        (nodeDragStart)="say('started to drag ' + $event.node.id)"
        (nodeDragStop)="say('dropped ' + $event.node.id)"
        (selectionDragStop)="say('dropped a selection of ' + $event.nodes.length)"
      >
        <wl-background variant="dots" />
        <wl-minimap />
        <wl-controls />
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="resetViewport()">reset transform</button>
          <button type="button" (click)="shuffle()">change pos</button>
          <button type="button" (click)="toggleClasses()">toggle classnames</button>
          <button type="button" (click)="showObject()">toObject</button>
          <button type="button" (click)="deleteSelected()">delete selected</button>
          <button type="button" (click)="deleteSome()">delete some</button>
          <button type="button" (click)="replace()">set nodes</button>
          <button type="button" (click)="rename()">update nodes</button>
          <button type="button" (click)="add()">add node</button>
          <button type="button" (click)="hidden.set(!hidden())">{{ hidden() ? 'show' : 'hide' }} flow</button>
        </wl-panel>
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
      @if (hidden()) {
        <button type="button" (click)="hidden.set(false)">show flow</button>
      }
    </div>
  `,
  styleUrl: '../basics.css',
  encapsulation: ViewEncapsulation.None,
})
export default class Basic {
  private readonly flow = injectFlow();

  protected readonly message = signal('Drag a node, or press a button.');
  protected readonly hidden = signal(false);

  protected readonly initialNodes: Node[] = [
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 }, className: 'light' },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 }, className: 'light' },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 }, className: 'light' },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 }, className: 'light' },
  ];
  protected readonly initialEdges: Edge[] = [
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ];
  protected readonly fitViewOptions: FitViewOptions = {
    // Room for the buttons above and the minimap below.
    padding: { top: '100px', left: '5%', right: '10%', bottom: '170px' },
  };

  protected say(message: string): void {
    this.message.set(message);
  }

  protected resetViewport(): void {
    void this.flow.setViewport({ x: 0, y: 0, zoom: 1 });
  }

  protected shuffle(): void {
    this.flow.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, position: { x: Math.random() * 400, y: Math.random() * 400 } })),
    );
  }

  protected toggleClasses(): void {
    this.flow.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, className: node.className === 'light' ? 'dark' : 'light' })),
    );
  }

  protected showObject(): void {
    const { nodes, edges, viewport } = this.flow.toObject();
    this.say(`${String(nodes.length)} nodes, ${String(edges.length)} edges, zoom ${viewport.zoom.toFixed(2)}`);
  }

  protected deleteSelected(): void {
    void this.flow.deleteElements({ nodes: this.flow.getSelectedNodes(), edges: this.flow.getSelectedEdges() });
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
    this.flow.transact(() => {
      for (const id of ['1', '2']) this.flow.updateNodeData(id, { label: 'update' });
    });
  }

  protected add(): void {
    this.flow.addNodes({
      id: crypto.randomUUID(),
      data: { label: 'Node' },
      position: { x: Math.random() * 300, y: Math.random() * 300 },
      className: 'light',
    });
    void this.flow.fitView();
  }
}
