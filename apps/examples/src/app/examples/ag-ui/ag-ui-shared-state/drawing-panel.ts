import { Component, computed, signal } from '@angular/core';
import { injectAgUi } from '@wireloom/plugins/ag-ui';
import { runFinished, runStarted, stream, type StreamEvent } from '../scripted-stream';

const parts = ['Order', 'Check stock', 'Pack', 'Ship', 'Invoice'];
const change = (...delta: object[]): StreamEvent => ({ type: 'STATE_DELTA', delta });

/** An empty diagram, then a node and its edge at a time. */
const drawing: readonly StreamEvent[] = [
  { type: 'STATE_SNAPSHOT', snapshot: { nodes: {}, edges: {} } },
  ...parts.map((label, index) =>
    change(
      { op: 'add', path: `/nodes/${String(index)}`, value: { position: { x: 0, y: index * 90 }, data: { label } } },
      ...(index > 0
        ? [{ op: 'add', path: `/edges/${String(index)}`, value: { source: String(index - 1), target: String(index) } }]
        : []),
    ),
  ),
  // One node goes beside the others, and one gets another text.
  change(
    { op: 'replace', path: '/nodes/4/position', value: { x: 200, y: 180 } },
    { op: 'replace', path: '/edges/4/source', value: '1' },
    { op: 'replace', path: '/nodes/3/data/label', value: 'Ship today' },
  ),
];

/** The second operation is about a node that does not exist, so the first one is not done either. */
const wrong: readonly StreamEvent[] = [
  change(
    { op: 'replace', path: '/nodes/0/data/label', value: 'Never seen' },
    { op: 'replace', path: '/nodes/missing/data/label', value: 'Nobody' },
  ),
];

/** Plays an agent that writes the diagram as shared state. */
@Component({
  selector: 'app-drawing-panel',
  template: `
    <button type="button" [disabled]="isBusy()" (click)="play(drawing)">Let the agent draw</button>
    <button type="button" [disabled]="isBusy()" (click)="play(wrong)">Send a change that does not fit</button>
    <p role="status">{{ line() }}</p>
  `,
  styles: `
    :host {
      display: block;
      width: 220px;
      font-size: 12px;
    }
  `,
})
export class DrawingPanel {
  private readonly agUi = injectAgUi();
  private runs = 0;
  protected readonly drawing = drawing;
  protected readonly wrong = wrong;
  protected readonly isBusy = signal(false);
  protected readonly line = computed(() => {
    const refused = this.agUi.refused();
    if (this.agUi.run.status() === 'running') return 'The agent draws.';
    if (refused) return `Refused: ${refused.error.issues?.[0]?.message ?? refused.error.message}`;
    return this.agUi.run.status() === 'finished' ? 'The diagram is ready.' : '';
  });

  protected async play(events: readonly StreamEvent[]): Promise<void> {
    this.isBusy.set(true);
    this.runs += 1;
    const runId = String(this.runs);
    const handled = [];
    for await (const event of stream([runStarted(runId), ...events, runFinished(runId)], 200)) {
      handled.push(this.agUi.handle(event));
    }
    await Promise.all(handled);
    this.isBusy.set(false);
  }
}
