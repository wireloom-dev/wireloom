import { Component, computed } from '@angular/core';
import { injectAgUi, type AgUiRunStatus } from '@wireloom/plugins/ag-ui';
import { runFinished, runStarted, stream, type StreamEvent } from '../scripted-stream';

const step = (stepName: string): StreamEvent[] => [
  { type: 'STEP_STARTED', stepName },
  { type: 'STEP_FINISHED', stepName },
];
const approval = { id: 'approval', reason: 'approval', message: 'Shall the report be published?' };

/** Up to the question. */
const first: readonly StreamEvent[] = [
  runStarted('1'),
  ...step('collect_data'),
  ...step('write_report'),
  { type: 'STEP_STARTED', stepName: 'wait_for_approval' },
  runFinished('1', { type: 'interrupt', interrupts: [approval] }),
];

/** After the answer, which the next run brings along. */
const resumed = (isYes: boolean): readonly StreamEvent[] => [
  runStarted('2', [{ interruptId: approval.id, status: 'resolved', payload: { approved: isYes } }]),
  ...(isYes
    ? [{ type: 'STEP_FINISHED', stepName: 'wait_for_approval' }, ...step('publish'), runFinished('2')]
    : [{ type: 'RUN_ERROR', message: 'The report was not approved.' }]),
];

const sentences: Readonly<Record<AgUiRunStatus, string>> = {
  idle: '',
  running: 'The agent works.',
  interrupted: 'The agent has a question.',
  finished: 'The report is published.',
  failed: 'The run has failed.',
  cancelled: 'The run was stopped.',
};

/** Starts the workflow and answers its question. */
@Component({
  selector: 'app-run-panel',
  template: `
    <button type="button" [disabled]="isRunning()" (click)="play(first)">Run the workflow</button>
    @for (question of run.interrupts(); track question.id) {
      <p>{{ question.message }}</p>
      <button type="button" (click)="play(resumed(true))">Publish it</button>
      <button type="button" (click)="play(resumed(false))">Do not publish it</button>
    }
    <p role="status">{{ sentence() }}</p>
    @if (run.error(); as error) {
      <p>{{ error.message }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      width: 220px;
      font-size: 12px;
    }
  `,
})
export class RunPanel {
  private readonly agUi = injectAgUi();
  protected readonly run = this.agUi.run;
  protected readonly first = first;
  protected readonly resumed = resumed;
  protected readonly isRunning = computed(() => this.run.status() === 'running');
  /** Only the state of the run is read out. The steps change too often for that; the nodes show them. */
  protected readonly sentence = computed(() => sentences[this.run.status()]);

  protected async play(events: readonly StreamEvent[]): Promise<void> {
    for await (const event of stream(events, 300)) await this.agUi.handle(event);
  }
}
