import { Component, signal } from '@angular/core';
import { injectFlowEvent, injectFlowRuntime, type FlowEventMap } from '@wireloom/primitives';

type Transaction = FlowEventMap['transaction'];
const origin = 'history';

/** Undo as an extension writes it: from the transactions of the flow around it and their inverses. */
@Component({
  selector: 'app-history',
  template: `
    <button type="button" (click)="undo()">Undo</button>
    <output id="steps">{{ steps().length }}</output>
  `,
})
export class History {
  private readonly transactions = injectFlowRuntime().transactions;
  protected readonly steps = signal<readonly Transaction[]>([]);

  constructor() {
    injectFlowEvent('transaction', (transaction) => {
      // A size the browser found out and a selection are no steps.
      const changes = [...transaction.nodeChanges, ...transaction.edgeChanges];
      const isStep = changes.some(({ type }) => type !== 'select' && type !== 'dimensions');
      if (isStep && transaction.meta.origin !== origin) this.steps.update((steps) => [...steps, transaction]);
    });
  }

  protected undo(): void {
    const last = this.steps().at(-1);
    if (!last) return;
    this.steps.update((steps) => steps.slice(0, -1));
    this.transactions.commit(last.inverse, { origin });
  }
}
