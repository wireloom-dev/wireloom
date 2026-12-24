import { Component, computed } from '@angular/core';
import { injectConnection } from '@wireloom/core';

/** Reads the connection that is being made. Any component inside the flow may. */
@Component({
  selector: 'app-connection-state',
  template: `<output class="readout">{{ text() }}</output>`,
})
export class ConnectionStatePanel {
  private readonly connection = injectConnection();

  protected readonly text = computed(() => {
    const connection = this.connection();
    if (!connection.inProgress) return 'no connection';
    const { fromNode, fromHandle, to, isValid, toNode } = connection;
    const target = toNode ? ` over node ${toNode.id}` : '';
    const verdict = isValid === null ? '' : isValid ? ', valid' : ', not valid';
    return `from ${fromNode.id} (${fromHandle.type}) to ${to.x.toFixed(0)} / ${to.y.toFixed(0)}${target}${verdict}`;
  });
}
