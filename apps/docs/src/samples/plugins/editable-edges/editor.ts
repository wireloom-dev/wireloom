import { Component, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { WlEditableEdges } from '@wireloom/plugins/editable-edges';

/** An edge with one control point. Select it to see its controls. */
@Component({
  selector: 'app-editor',
  imports: [WlEditableEdges, Wireloom],
  template: `<wire-loom wlEditableEdges [(nodes)]="nodes" [(edges)]="edges" />`,
})
export class Editor {
  protected readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 300, y: 200 }, data: { label: 'B' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    {
      id: 'a-b',
      source: 'a',
      target: 'b',
      type: 'editable-catmull-rom',
      pathOptions: { points: [{ x: 120, y: 140 }] },
    },
  ]);
}
