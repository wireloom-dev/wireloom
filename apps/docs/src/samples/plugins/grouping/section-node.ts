import { Component, computed, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { injectGrouping } from '@wireloom/plugins/grouping';

@Component({
  selector: 'app-section-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    <button type="button" class="nodrag" [attr.aria-expanded]="open()" (click)="grouping.toggle(id())">
      {{ data().label }}
    </button>
    <wl-handle type="source" position="bottom" />
  `,
})
export class SectionNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ label: string }>();
  protected readonly grouping = injectGrouping();
  protected readonly open = computed(() => !this.grouping.isCollapsed(this.id()));
}
