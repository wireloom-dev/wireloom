import { Component, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type ConnectEndEvent, type Edge, type Node } from '@wireloom/core';

/**
 * A connection that is dropped on the pane makes a node there, and an edge to it. `(connectEnd)` says how the
 * connection ended, and `screenToFlowPosition` where on the canvas that is.
 */
@Component({
  selector: 'app-add-node-on-edge-drop',
  imports: [Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" (connectEnd)="add($event)" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <wl-panel position="top-left">Drag from a handle and drop on the empty canvas.</wl-panel>
    </wire-loom>
  `,
})
export default class AddNodeOnEdgeDrop {
  private readonly flow = injectFlow();
  private added = 0;

  protected readonly nodes = signal<Node[]>([
    { id: '0', type: 'input', data: { label: 'Node' }, position: { x: 0, y: 50 } },
  ]);
  protected readonly edges = signal<Edge[]>([]);

  protected add({ event, connectionState }: ConnectEndEvent): void {
    const { fromNode, fromHandle, toNode } = connectionState;
    // Dropped on a handle or on a node, or cancelled: nothing to add.
    if (!event || !fromNode || toNode) return;
    const position = this.flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    if (this.flow.getIntersectingNodes({ ...position, width: 1, height: 1 }).length > 0) return;
    const id = String(++this.added);
    this.flow.transact(() => {
      this.flow.addNodes({ id, position, data: { label: `Node ${id}` }, origin: [0.5, 0] });
      const [source, target] = fromHandle.type === 'source' ? [fromNode.id, id] : [id, fromNode.id];
      this.flow.addEdges({ id: `e-${id}`, source, target });
    });
  }
}
