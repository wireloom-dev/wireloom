import { Component } from '@angular/core';
import { Panel, injectConnection } from '@wireloom/core';

/** What `injectConnection()` knows about the connection the user is making. */
@Component({
  selector: 'app-connection-status',
  imports: [Panel],
  template: `
    @if (connection(); as connection) {
      @if (connection.inProgress) {
        <wl-panel position="top-right">
          <strong>Connection</strong>
          <div>to: {{ connection.to.x.toFixed() }}, {{ connection.to.y.toFixed() }}</div>
          <div>valid: {{ connection.isValid ?? 'no handle' }}</div>
          <div>from: {{ connection.fromNode.id }} ({{ connection.fromHandle.type }})</div>
          <div>over: {{ connection.toNode?.id ?? 'nothing' }}</div>
        </wl-panel>
      }
    }
  `,
})
export class ConnectionStatus {
  protected readonly connection = injectConnection();
}
