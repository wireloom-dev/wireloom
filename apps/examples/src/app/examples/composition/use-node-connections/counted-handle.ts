import { Component, inject, input } from '@angular/core';
import { Handle, injectNodeConnections, injectNodeId, type HandleType, type NodeConnection } from '@wireloom/core';
import { ConnectionLog } from './connection-log';

/** A handle that knows its own connections: `injectNodeConnections()`, narrowed to this handle. */
@Component({
  selector: 'app-counted-handle',
  imports: [Handle],
  template: `
    <wl-handle
      [type]="type()"
      [position]="type() === 'target' ? 'left' : 'right'"
      [id]="handleId()"
      [style.top]="top()"
    >
      <span class="count">{{ connections().length }}</span>
    </wl-handle>
  `,
})
export class CountedHandle {
  readonly type = input.required<HandleType>();
  readonly handleId = input<string | null>(null);
  readonly top = input<string>();

  private readonly log = inject(ConnectionLog);
  private readonly nodeId = injectNodeId();

  protected readonly connections = injectNodeConnections({
    handleType: this.type,
    handleId: this.handleId,
    onConnect: (connections) => {
      this.tell('connected', connections);
    },
    onDisconnect: (connections) => {
      this.tell('disconnected', connections);
    },
  });

  private tell(what: string, connections: NodeConnection[]): void {
    const ends = connections.map(({ source, target }) => `${source} to ${target}`).join(', ');
    this.log.last.set(`node ${this.nodeId()} ${what}: ${ends}`);
  }
}
