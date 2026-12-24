import { Component, signal } from '@angular/core';
import { ConnectionLineTemplate, Wireloom, type Edge, type Node } from '@wireloom/core';
import { SnapNode } from './snap-node';

/**
 * A connection line that snaps: within `connectionRadius` of a handle the line ends on the handle and a drop
 * connects. The end of the line and the node near it are coloured by how close they are.
 */
@Component({
  selector: 'app-snap-handle',
  imports: [ConnectionLineTemplate, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" [connectionRadius]="50" fitView>
      <ng-template wlConnectionLine let-connection let-path="path">
        <svg:path [attr.d]="path" fill="none" stroke="#222" stroke-width="1.5" />
        <svg:circle
          class="end"
          [attr.cx]="connection.to.x"
          [attr.cy]="connection.to.y"
          r="3"
          fill="#fff"
          stroke-width="1.5"
          [attr.stroke]="connection.isValid ? '#10b981' : '#222'"
        />
      </ng-template>
    </wire-loom>
  `,
})
export default class SnapHandle {
  protected readonly nodeTypes = { snap: SnapNode };
  protected readonly nodes = signal<Node[]>(
    [
      { x: 0, y: 0 },
      { x: 150, y: 150 },
      { x: 300, y: 0 },
    ].map((position, index) => ({
      id: String(index + 1),
      type: 'snap',
      position,
      data: { label: `Node ${String(index + 1)}` },
    })),
  );
  protected readonly edges = signal<Edge[]>([]);
}
