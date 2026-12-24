import { Component, computed, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { injectGrouping } from '@wireloom/plugins/grouping';

/** A group. It has handles, because the edges of what is inside end at them while it is collapsed. */
@Component({
  selector: 'app-area-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <button type="button" class="fold nodrag" [attr.aria-expanded]="open()" (click)="grouping.toggle(id())">
      {{ data().label ?? 'Group' }}
    </button>
    <wl-handle type="source" position="right" />
  `,
  host: { class: 'area', '[class.closed]': '!open()' },
})
export class AreaNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ label?: string }>();
  protected readonly grouping = injectGrouping();
  protected readonly open = computed(() => !this.grouping.isCollapsed(this.id()));
}
