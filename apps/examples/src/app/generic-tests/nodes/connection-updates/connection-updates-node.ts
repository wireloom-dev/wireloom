import { Component, computed, signal } from '@angular/core';
import { injectFlow, injectNodeConnections, type NodeConnection } from '@wireloom/core';

/** Prints the connections of node `a`, and which of them came and went. */
@Component({
  selector: 'app-connection-updates-node',
  template: `
    <output data-testid="connections">{{ edgeIds() }}</output>
    <output data-testid="connection-events">{{ events().join(',') }}</output>
    <button type="button" (click)="add()">Add connection</button>
    <button type="button" (click)="remove()">Remove connection</button>
    <button type="button" (click)="flow.setEdges([])">Remove all connections</button>
  `,
  host: { class: 'nodrag nopan' },
})
export class ConnectionUpdatesNode {
  protected readonly flow = injectFlow();
  protected readonly events = signal<readonly string[]>([]);
  private readonly connections = injectNodeConnections({
    id: 'a',
    onConnect: (connections) => {
      this.log('connect', connections);
    },
    onDisconnect: (connections) => {
      this.log('disconnect', connections);
    },
  });
  protected readonly edgeIds = computed(() =>
    this.connections()
      .map(({ edgeId }) => edgeId)
      .join(','),
  );

  protected add(): void {
    this.flow.setEdges((edges) => [...edges, { id: 'ac', source: 'a', target: 'c' }]);
  }

  protected remove(): void {
    this.flow.setEdges((edges) => edges.filter(({ id }) => id !== 'ab'));
  }

  private log(event: string, connections: NodeConnection[]): void {
    this.events.update((events) => [...events, ...connections.map(({ edgeId }) => `${event}:${edgeId}`)]);
  }
}
