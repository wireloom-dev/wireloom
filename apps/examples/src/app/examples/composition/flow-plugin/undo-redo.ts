import { DestroyRef, Directive, inject, signal } from '@angular/core';
import { injectFlowEvent, injectFlowRuntime, type CommittedTransaction } from '@wireloom/core';

const origin = 'history';

/** What a step is made of. A selection is none, and neither is a size the browser has found out. */
const isStep = ({ meta, nodeChanges, edgeChanges }: CommittedTransaction): boolean =>
  meta.origin !== origin &&
  [...nodeChanges, ...edgeChanges].some(
    (change) => change.type !== 'select' && !(change.type === 'dimensions' && !change.setAttributes),
  );

/**
 * A plugin of the flow it is on: it keeps the committed transactions and adds the commands `history.undo` and
 * `history.redo`, with their keys. Every change takes the one write path, so there is nothing else to watch.
 */
@Directive({ selector: 'wire-loom[appUndoRedo], [wlFlow][appUndoRedo]' })
export class UndoRedo {
  private readonly runtime = injectFlowRuntime();
  private readonly done = signal<readonly CommittedTransaction[]>([]);
  private readonly undone = signal<readonly CommittedTransaction[]>([]);

  constructor() {
    injectFlowEvent('transaction', (transaction) => {
      if (!isStep(transaction)) return;
      this.done.update((steps) => [...steps, transaction]);
      this.undone.set([]);
    });
    const { commands, keymap } = this.runtime;
    const ends = [
      commands.register({
        id: 'history.undo',
        canExecute: () => this.done().length > 0,
        execute: () => {
          this.step(this.done, this.undone, ({ inverse }) => inverse);
        },
      }),
      commands.register({
        id: 'history.redo',
        canExecute: () => this.undone().length > 0,
        execute: () => {
          this.step(this.undone, this.done, (transaction) => transaction);
        },
      }),
      keymap.bind({ keyCode: ['Control+z', 'Meta+z'], command: 'history.undo' }),
      keymap.bind({ keyCode: ['Control+y', 'Meta+y'], command: 'history.redo' }),
    ];
    inject(DestroyRef).onDestroy(() => {
      for (const end of ends) end();
    });
  }

  private step(
    from: typeof this.done,
    to: typeof this.done,
    changesOf: (transaction: CommittedTransaction) => CommittedTransaction['inverse'],
  ): void {
    const last = from().at(-1);
    if (!last) return;
    from.update((steps) => steps.slice(0, -1));
    to.update((steps) => [...steps, last]);
    const { nodeChanges, edgeChanges, nodeOrder, edgeOrder } = changesOf(last);
    this.runtime.transactions.commit(
      { nodeChanges, edgeChanges, ...(nodeOrder && { nodeOrder }), ...(edgeOrder && { edgeOrder }) },
      { origin },
    );
  }
}
