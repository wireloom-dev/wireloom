import { Component, signal } from '@angular/core';
import { ConnectionLineTemplate, MarkerType, Wireloom, getStraightPath, type Edge, type Node } from '@wireloom/core';
import { EasyNode } from './easy-node';
import { StraightFloatingEdge } from './straight-floating-edge';

/**
 * Forgiving connections: the whole body of a node is a handle, the line is straight and the edges float between
 * the borders. `injectConnection()` tells a node whether it is the start or a possible end.
 */
@Component({
  selector: 'app-easy-connect',
  imports: [ConnectionLineTemplate, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [nodeTypes]="nodeTypes"
      [edgeTypes]="edgeTypes"
      [defaultEdgeOptions]="defaultEdgeOptions"
      fitView
    >
      <ng-template wlConnectionLine let-connection>
        <svg:path [attr.d]="line(connection.from, connection.to)" fill="none" stroke="black" stroke-width="3" />
        <svg:circle [attr.cx]="connection.to.x" [attr.cy]="connection.to.y" r="3" fill="black" />
      </ng-template>
    </wire-loom>
  `,
})
export default class EasyConnect {
  protected readonly nodeTypes = { easy: EasyNode };
  protected readonly edgeTypes = { floating: StraightFloatingEdge };
  protected readonly defaultEdgeOptions = {
    type: 'floating',
    style: { strokeWidth: 3, stroke: 'black' },
    markerEnd: { type: MarkerType.ArrowClosed, color: 'black' },
  };
  protected readonly nodes = signal<Node[]>(
    [
      { x: 0, y: 0 },
      { x: 250, y: 320 },
      { x: 40, y: 300 },
      { x: 300, y: 0 },
    ].map((position, index) => ({ id: String(index + 1), type: 'easy', position, data: {} })),
  );
  protected readonly edges = signal<Edge[]>([]);

  protected line(from: { x: number; y: number }, to: { x: number; y: number }): string {
    return getStraightPath({ sourceX: from.x, sourceY: from.y, targetX: to.x, targetY: to.y })[0];
  }
}
