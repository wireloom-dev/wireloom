import { Component, signal } from '@angular/core';
import {
  ConnectionLineTemplate,
  Wireloom,
  getBezierPath,
  type ConnectionInProgress,
  type Edge,
  type Node,
} from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { floatingEnds, rectOf } from '../floating';
import { FloatingEdge } from './floating-edge';

const centre = { x: 400, y: 300 };

/** Eight nodes in a circle around a target. The second is a child of the first. */
const around: Node[] = Array.from({ length: 8 }, (_, index) => {
  const angle = (index * Math.PI) / 4;
  const position = { x: centre.x + 250 * Math.cos(angle), y: centre.y + 250 * Math.sin(angle) };
  return {
    id: String(index),
    data: { label: 'Source' },
    ...(index === 1 ? { position: { x: 0, y: 60 }, parentId: '0' } : { position }),
  };
});

/**
 * Floating edges: their ends move around the borders of the nodes, computed from `injectInternalNode()`. The
 * connection line does the same, as an `<ng-template wlConnectionLine>`.
 */
@Component({
  selector: 'app-floating-edges',
  imports: [Background, ConnectionLineTemplate, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" [defaultEdgeOptions]="options" fitView>
      <ng-template wlConnectionLine let-connection>
        @let to = connection.to;
        <svg:path [attr.d]="line(connection)" fill="none" stroke="#222" stroke-width="1.5" />
        <svg:circle [attr.cx]="to.x" [attr.cy]="to.y" r="3" fill="#fff" stroke="#222" stroke-width="1.5" />
      </ng-template>
      <wl-background />
    </wire-loom>
  `,
})
export default class FloatingEdges {
  protected readonly edgeTypes = { floating: FloatingEdge };
  protected readonly options = { type: 'floating' };
  protected readonly nodes = signal<Node[]>([{ id: 'target', data: { label: 'Target' }, position: centre }, ...around]);
  protected readonly edges = signal<Edge[]>(
    around.map(({ id }) => ({ id: `edge-${id}`, source: id, target: 'target' })),
  );

  protected line({ fromNode, to }: ConnectionInProgress): string {
    // The pointer is a rectangle without a size.
    return getBezierPath(floatingEnds(rectOf(fromNode), { ...to, width: 0, height: 0 }))[0];
  }
}
