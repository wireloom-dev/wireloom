import { Component, ViewEncapsulation, inject } from '@angular/core';
import { FLOW_ID, FlowAnnouncer, FlowOptions } from '@wireloom/primitives';
import { followChanges } from './follow-changes';

/*
 * Adapted from xyflow, packages/react/src/components/A11yDescriptions/index.tsx at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */

/** The texts nodes and edges refer to, and the region that announces what happened. */
@Component({
  selector: 'div[wlKitDescriptions]',
  template: `
    <!-- Upstream has the two texts under each other's key, and swaps them back like this. -->
    <div [id]="'angular-flow__node-desc-' + flowId()" hidden>
      {{ messages()[silent() ? 'node.a11yDescription.default' : 'node.a11yDescription.keyboardDisabled'] }}
    </div>
    <div [id]="'angular-flow__edge-desc-' + flowId()" hidden>
      {{ messages()['edge.a11yDescription.default'] }}
    </div>
    @if (!silent()) {
      <div [id]="'angular-flow__aria-live-' + flowId()" aria-live="assertive" aria-atomic="true">
        {{ message() }}
      </div>
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class A11yDescriptions {
  private readonly announcer = inject(FlowAnnouncer);
  protected readonly flowId = inject(FLOW_ID);
  protected readonly messages = this.announcer.messages;
  protected readonly message = this.announcer.message;
  protected readonly silent = inject(FlowOptions).get('disableKeyboardA11y');

  constructor() {
    followChanges();
  }
}
