import { Component, signal } from '@angular/core';
import { Position, Wireloom, type Edge, type Node, type NodeHandle } from '@wireloom/core';

// What the server cannot measure: the size of each node and the place of its handles, from its top left corner.
const size = { width: 150, height: 40 };
const handles: NodeHandle[] = [
  { type: 'target', position: Position.Top, x: 75, y: 0 },
  { type: 'source', position: Position.Bottom, x: 75, y: 40 },
];

@Component({
  selector: 'app-server-flow',
  imports: [Wireloom],
  template: `
    <div style="width: 800px; height: 400px">
      <wire-loom [nodes]="nodes()" [edges]="edges()" [width]="800" [height]="400" fitView />
    </div>
  `,
})
export class ServerFlow {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'On the server' }, ...size, handles },
    { id: 'b', position: { x: 0, y: 120 }, data: { label: 'And hydrated' }, ...size, handles },
  ]);
  protected readonly edges = signal<Edge[]>([{ id: 'a-b', source: 'a', target: 'b' }]);
}
