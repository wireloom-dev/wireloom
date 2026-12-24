import { Component, computed, input } from '@angular/core';
import { Handle, injectConnection, injectUpdateNodeInternals } from '@wireloom/core';

/**
 * A node whose target handles step aside while a connection is being made. That is a binding in the template.
 * A `transform` changes no size the flow could see, so the node says when a handle has arrived, with
 * `injectUpdateNodeInternals()`.
 */
@Component({
  selector: 'app-moving-handle-node',
  imports: [Handle],
  template: `
    <div class="targets">
      <wl-handle type="target" id="a" position="left" [style.transform]="shift()" (transitionend)="measure()" />
      <wl-handle type="target" id="b" position="left" [style.transform]="shift()" (transitionend)="measure()" />
    </div>
    <div class="body">
      moving handles
      <wl-handle type="source" position="right" />
    </div>
  `,
})
export class MovingHandleNode {
  readonly id = input.required<string>();

  private readonly updateNodeInternals = injectUpdateNodeInternals();
  private readonly connecting = injectConnection((connection) => connection.inProgress);
  protected readonly shift = computed(() => (this.connecting() ? 'translate(-20px, 0)' : 'translate(-50%, 0)'));

  protected measure(): void {
    this.updateNodeInternals(this.id());
  }
}
