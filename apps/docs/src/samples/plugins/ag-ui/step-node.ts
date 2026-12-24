import { Component, computed, input } from '@angular/core';
import { injectAgUi } from '@wireloom/plugins/ag-ui';

/** The node ids by the names of the steps. */
const nodeOfStep = { collect_data: 'collect', write_report: 'write' };

@Component({
  selector: 'app-step-node',
  template: `{{ data().label }}: {{ status() }}`,
  host: { '[class.running]': "status() === 'running'" },
})
export class StepNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ label: string }>();
  private readonly statuses = injectAgUi().run.nodes(nodeOfStep);
  protected readonly status = computed(() => this.statuses().get(this.id()) ?? 'waiting');
}
