import { Component } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { DashedEdge } from './dashed-edge';

/**
 * A component under the name `default` in `edgeTypes` replaces the built-in edge, for every edge that names no
 * type of its own.
 */
@Component({
  selector: 'app-default-edge-overwrite',
  imports: [Background, Wireloom],
  template: `
    <wire-loom [defaultNodes]="nodes" [defaultEdges]="edges" [edgeTypes]="edgeTypes" fitView>
      <wl-background variant="lines" />
    </wire-loom>
  `,
})
export default class DefaultEdgeOverwrite {
  protected readonly edgeTypes = { default: DashedEdge };
  protected readonly nodes: Node[] = [
    { id: '1', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
  ];
  protected readonly edges: Edge[] = [{ id: 'e1-2', source: '1', target: '2' }];
}
