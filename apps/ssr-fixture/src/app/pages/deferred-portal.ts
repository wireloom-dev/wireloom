import { Component, signal } from '@angular/core';
import { Handle, Wireloom, injectNodeContext } from '@wireloom/core';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import { box, frame } from '../graph';

/** A node that lets its toolbar wait for a click, which the library does not support (ADR-0020). */
@Component({
  selector: 'app-waiting',
  imports: [Handle, NodeToolbar],
  template: `
    <wl-handle type="target" position="top" />
    @defer (hydrate on interaction) {
      <button type="button">Hydrate {{ node.id() }}</button>
      <wl-node-toolbar [isVisible]="true"
        ><b>Tool of {{ node.id() }}</b></wl-node-toolbar
      >
    }
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'card' },
})
class WaitingNode {
  protected readonly node = injectNodeContext();
}

/** A trigger for hydration between a flow and a portal. */
@Component({
  selector: 'app-deferred-portal',
  imports: [Wireloom],
  template: `
    <div class="frame">
      <wire-loom
        [(nodes)]="nodes"
        [nodeTypes]="{ waiting: WaitingNode }"
        [width]="frame.width"
        [height]="frame.height"
        fitView
      />
    </div>
  `,
})
export class DeferredPortal {
  protected readonly frame = frame;
  protected readonly WaitingNode = WaitingNode;
  protected readonly nodes = signal([box('a', 0, 60, { type: 'waiting' })]);
}
