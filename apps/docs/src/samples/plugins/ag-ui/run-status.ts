import { Component, computed } from '@angular/core';
import { injectAgUi } from '@wireloom/plugins/ag-ui';

const sentences = {
  idle: '',
  running: 'The agent works.',
  interrupted: 'The agent has a question.',
  finished: 'The agent is done.',
  failed: 'The run has failed.',
  cancelled: 'The run was stopped.',
};

@Component({
  selector: 'app-run-status',
  template: `<p role="status">{{ sentence() }}</p>`,
})
export class RunStatus {
  private readonly run = injectAgUi().run;
  protected readonly sentence = computed(() => sentences[this.run.status()]);
}
