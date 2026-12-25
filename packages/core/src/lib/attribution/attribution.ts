import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { FlowAnnouncer, FlowOptions } from '@wireloom/primitives';
import { registerPanel, sidesOf } from '../panel/panel-part';

/**
 * The credit to xyflow (plan/OPEN-DECISIONS.md, D2), a panel at `attributionPosition`. The shell
 * leaves it out for `proOptions.hideAttribution`.
 *
 * Upstream also asks, in an attribute and with a warning in the console, to hide it only with a
 * subscription to React Flow Pro. That is an offer of xyflow for its own library, so it is not here.
 */
@Component({
  selector: 'div[wlKitAttribution]',
  template: `<a
    href="https://github.com/xyflow/xyflow"
    target="_blank"
    rel="noopener noreferrer"
    [attr.aria-label]="messages()['attribution.ariaLabel']"
    >xyflow</a
  >`,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'angular-flow__attribution angular-flow__panel', '[class]': 'sides()' },
})
export class Attribution {
  /** The texts of the flow. */
  protected readonly messages = inject(FlowAnnouncer).messages;
  private readonly position = inject(FlowOptions).get('attributionPosition');

  /** The class of each side the element touches. */
  protected readonly sides = computed(() => sidesOf(this.position()));

  constructor() {
    registerPanel();
  }
}
