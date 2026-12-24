import { Component, model } from '@angular/core';
import { Wireloom, provideWireloom, withSpatialIndex, type Edge, type Node } from '@wireloom/core';
import { packedRTree } from '@wireloom/plugins/spatial-index';

@Component({
  selector: 'app-large-diagram',
  imports: [Wireloom],
  // The whole change. In the providers of the application it counts for every flow.
  providers: [provideWireloom(withSpatialIndex(packedRTree))],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" onlyRenderVisibleElements />`,
})
export class LargeDiagram {
  readonly nodes = model<Node[]>([]);
  readonly edges = model<Edge[]>([]);
}
