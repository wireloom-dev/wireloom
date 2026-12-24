import { Component } from '@angular/core';
import { MarkerType, Wireloom } from '@wireloom/core';
import { edges, nodes } from './elements';

/**
 * How a smooth step edge finds its way between sides that face each other, look the same way or are at a right
 * angle, and what `pathOptions` changes: the `offset`, the `borderRadius` and the `stepPosition` of the bend.
 */
@Component({
  selector: 'app-edge-routing',
  imports: [Wireloom],
  template: `<wire-loom
    [defaultNodes]="nodes"
    [defaultEdges]="edges"
    [defaultEdgeOptions]="defaultEdgeOptions"
    fitView
  />`,
})
export default class EdgeRouting {
  protected readonly nodes = nodes;
  protected readonly edges = edges;
  protected readonly defaultEdgeOptions = {
    label: 'Edge Label',
    type: 'smoothstep',
    markerEnd: { type: MarkerType.ArrowClosed },
    style: { strokeWidth: 1 },
  };
}
