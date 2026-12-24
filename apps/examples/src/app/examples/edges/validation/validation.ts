import { Component, signal } from '@angular/core';
import { Handle, WlNodeType, Wireloom, type Connection, type Edge, type Node } from '@wireloom/core';
import { ConnectionStatus } from './connection-status';

/**
 * `isValidConnection` is the `canConnect` guard of the flow: here only node B may be the target. A handle shows
 * whether a drop would connect. Ends of edges can be dragged, which `edgesReconnectable` switches on.
 */
@Component({
  selector: 'app-validation',
  imports: [ConnectionStatus, Handle, WlNodeType, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [isValidConnection]="canConnect"
      [selectNodesOnDrag]="false"
      edgesReconnectable
      fitView
      [fitViewOptions]="{ maxZoom: 1.5 }"
    >
      <ng-template wlNodeType="start">
        <div>Only connectable with B</div>
        <wl-handle type="source" position="right" />
      </ng-template>
      <ng-template wlNodeType="step" let-node>
        <wl-handle type="target" position="top" [connectableStart]="false" />
        <div>{{ node.id }}</div>
        <wl-handle type="source" position="right" />
      </ng-template>
      <app-connection-status />
    </wire-loom>
  `,
  styles: `
    wire-loom ::ng-deep :is(.angular-flow__node-start, .angular-flow__node-step) {
      width: 150px;
      padding: 10px;
      border: 1px solid #222;
      border-radius: 5px;
      text-align: center;
    }
    wire-loom ::ng-deep .connectingto {
      background: #ff6060;
    }
    wire-loom ::ng-deep .valid {
      background: #55dd99;
    }
  `,
})
export default class Validation {
  protected readonly canConnect = ({ target }: Connection | Edge): boolean => target === 'B';
  protected readonly nodes = signal<Node[]>([
    { id: '0', type: 'start', position: { x: 0, y: 150 }, data: {} },
    { id: 'A', type: 'step', position: { x: 250, y: 0 }, data: {} },
    { id: 'B', type: 'step', position: { x: 250, y: 150 }, data: {} },
    { id: 'C', type: 'step', position: { x: 250, y: 300 }, data: {} },
  ]);
  protected readonly edges = signal<Edge[]>([]);
}
