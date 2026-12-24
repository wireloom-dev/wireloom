import { Component, computed, input } from '@angular/core';
import { Handle } from '@wireloom/core';
import { injectAgUi, type AgUiStepStatus } from '@wireloom/plugins/ag-ui';

/** Which node shows which step of the agent. */
export const nodeOfStep: Readonly<Record<string, string>> = {
  collect_data: 'collect',
  write_report: 'write',
  wait_for_approval: 'approve',
  publish: 'publish',
};

const words: Readonly<Record<AgUiStepStatus, string>> = {
  running: 'working',
  interrupted: 'waits for you',
  finished: 'done',
  failed: 'failed',
  cancelled: 'stopped',
};

/** A node of the workflow. The word says the same as the colour. */
@Component({
  selector: 'app-step-node',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="top" />
    <strong>{{ data().label }}</strong>
    <span class="word">{{ word() }}</span>
    <wl-handle type="source" position="bottom" />
  `,
  host: { class: 'step', '[class]': 'status()' },
  styles: `
    :host {
      display: block;
      width: 150px;
      padding: 8px;
      border: 2px solid #8a8a8a;
      border-radius: 6px;
      background: #fff;
      color: #222;
      text-align: center;
    }
    :host(.running) {
      border-color: #1a5fd0;
      box-shadow: 0 0 0 4px #1a5fd033;
    }
    :host(.interrupted) {
      border-color: #b45f00;
    }
    :host(.finished) {
      border-color: #1b7f3b;
    }
    :host(.failed),
    :host(.cancelled) {
      border-color: #b3261e;
    }
    .word {
      display: block;
      min-height: 1.4em;
      font-size: 12px;
    }
  `,
})
export class StepNode {
  readonly id = input.required<string>();
  readonly data = input.required<{ label: string }>();
  private readonly statuses = injectAgUi().run.nodes(nodeOfStep);
  protected readonly status = computed(() => this.statuses().get(this.id()) ?? 'waiting');
  protected readonly word = computed(() => {
    const status = this.statuses().get(this.id());
    return status ? words[status] : '';
  });
}
