import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';

/** Three groups, each with 36 nodes in it, and an edge from each node to the next. */
function graph(): { nodes: Node[]; edges: Edge[] } {
  const groups = ['x', 'y', 'z'].map((id, n): Node => ({
    id,
    type: 'group',
    position: { x: n * 1500, y: 0 },
    width: 1300,
    height: 660,
    data: {},
  }));
  const leaves = groups.flatMap(({ id: parentId }) =>
    Array.from({ length: 36 }, (_, n): Node => ({
      id: `${parentId}${String(n)}`,
      parentId,
      position: { x: 20 + (n % 6) * 210, y: 20 + Math.floor(n / 6) * 105 },
      width: 150,
      height: 40,
      data: { label: `${parentId}${String(n)}` },
    })),
  );
  const edges = leaves.slice(1).map(({ id }, n): Edge => ({ id: `e${id}`, source: leaves[n]?.id ?? '', target: id }));
  return { nodes: [...groups, ...leaves], edges };
}

@Component({
  selector: 'app-large',
  imports: [Wireloom],
  template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges" [width]="1000" [height]="600" onlyRenderVisibleElements />`,
  encapsulation: ViewEncapsulation.None,
})
export class Large {
  readonly nodes = signal(graph().nodes);
  readonly edges = signal(graph().edges);
}
