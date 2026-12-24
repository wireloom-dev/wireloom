import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { shapeHandles, shapeNodeTypes } from '@wireloom/plugins/shapes';

/** A small flowchart. The one line that registers the shapes is `[nodeTypes]`. */
@Component({
  selector: 'app-editor',
  imports: [Wireloom],
  template: `<wire-loom [nodeTypes]="nodeTypes" [(nodes)]="nodes" [(edges)]="edges" fitView />`,
})
export class Editor {
  protected readonly nodeTypes = shapeNodeTypes;
  protected readonly nodes = signal<Node[]>([
    {
      id: 'ask',
      type: 'diamond',
      position: { x: 0, y: 0 },
      width: 140,
      height: 90,
      // For the edges in the server's HTML. Leave it out in a flow that renders in the browser only.
      handles: shapeHandles('diamond', 140, 90),
      data: { label: 'Ready?' },
    },
    { id: 'note', type: 'note', position: { x: 220, y: 0 }, data: { label: 'Ask again on Monday.', fill: '#ffd8a8' } },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
