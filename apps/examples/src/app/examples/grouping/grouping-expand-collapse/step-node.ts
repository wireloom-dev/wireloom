import { Component, computed, input } from '@angular/core';
import { Handle, injectNodeConnections } from '@wireloom/core';
import { injectGrouping } from '@wireloom/plugins/grouping';

/** A step. One that others follow can hide them. */
@Component({
  selector: 'app-step-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    {{ data().label }}
    @if (next().length > 0) {
      <button
        type="button"
        class="fold nodrag"
        [attr.aria-label]="'What follows ' + data().label"
        [attr.aria-expanded]="open()"
        (click)="grouping.toggle(id())"
      ></button>
    }
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'step' },
})
export class StepNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ label: string }>();
  protected readonly grouping = injectGrouping();
  protected readonly next = injectNodeConnections({ handleType: 'source' });
  protected readonly open = computed(() => !this.grouping.isCollapsed(this.id()));
}
