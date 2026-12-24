import { Component } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

/** A flow that reads its nodes and edges once, when it is created, and fits them into view. */
@Component({
  selector: 'app-remount-flow',
  imports: [Background, Controls, MiniMap, Wireloom],
  template: `
    <wire-loom fitView [defaultNodes]="initialNodes" [defaultEdges]="initialEdges">
      <wl-background />
      <wl-controls />
      <wl-minimap pannable zoomable />
    </wire-loom>
  `,
})
export class RemountFlow {
  protected readonly initialNodes: Node[] = [
    { id: '1', position: { x: 0, y: 0 }, data: { label: 'Root' } },
    { id: '2', position: { x: 0, y: 120 }, data: { label: 'Child A' } },
    { id: '3', position: { x: 180, y: 120 }, data: { label: 'Child B' } },
    { id: '4', position: { x: 360, y: 120 }, data: { label: 'Child C' } },
  ];
  protected readonly initialEdges: Edge[] = [
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
    { id: 'e1-4', source: '1', target: '4' },
  ];
}
