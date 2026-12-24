import { Component, signal } from '@angular/core';
import { Panel, injectFlowEvent, type NodeChange } from '@wireloom/core';

function describe(change: NodeChange): string {
  switch (change.type) {
    case 'position':
      return change.position ? `${change.position.x.toFixed(1)}, ${change.position.y.toFixed(1)}` : 'drag ended';
    case 'dimensions':
      return `${String(change.dimensions?.width ?? '?')} × ${String(change.dimensions?.height ?? '?')}`;
    case 'select':
      return change.selected ? 'select' : 'unselect';
    default:
      return '';
  }
}

/** The last changes of the nodes, from the committed transactions of the flow. */
@Component({
  selector: 'app-change-logger',
  imports: [Panel],
  template: `
    <wl-panel position="bottom-right" class="log">
      <strong>Change Logger</strong>
      <ol aria-label="Changes">
        @for (entry of entries(); track entry.number) {
          <li>{{ entry.text }}</li>
        } @empty {
          <li>no changes triggered</li>
        }
      </ol>
    </wl-panel>
  `,
})
export class ChangeLogger {
  protected readonly entries = signal<readonly { number: number; text: string }[]>([]);
  private seen = 0;

  constructor() {
    injectFlowEvent('transaction', ({ nodeChanges }) => {
      const added = nodeChanges.map((change) => ({
        number: ++this.seen,
        text: `node ${change.id}: ${change.type} ${describe(change)}`,
      }));
      this.entries.update((entries) => [...added.reverse(), ...entries].slice(0, 20));
    });
  }
}
