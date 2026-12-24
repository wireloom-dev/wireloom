import { DestroyRef, Directive, inject, signal } from '@angular/core';
import { injectFlowEvent, injectFlowRuntime, type CommittedTransaction, type JsonSchema } from '@wireloom/core';

const noInput: JsonSchema = { type: 'object', additionalProperties: false };

/** Neither what a history did itself, nor a selection, nor a size the browser found out, is a step. */
const isStep = ({ meta, nodeChanges, edgeChanges }: CommittedTransaction): boolean =>
  meta.origin !== 'history' &&
  [...nodeChanges, ...edgeChanges].some(
    (change) => change.type !== 'select' && !(change.type === 'dimensions' && !change.setAttributes),
  );

/** Undo and redo for the flow it is on. */
@Directive({ selector: 'wire-loom[appHistory], [wlFlow][appHistory], wl-flow-provider[appHistory]' })
export class History {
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
        title: 'Undo',
        tool: { description: 'Takes back the last step.', inputSchema: noInput },
        canExecute: () => this.done().length > 0,
        execute: () => {
          const step = this.take(this.done, this.undone);
          if (step) this.runtime.transactions.commit(step.inverse, { origin: 'history', label: 'undo' });
        },
      }),
      commands.register({
        id: 'history.redo',
        title: 'Redo',
        tool: { description: 'Repeats the step that was taken back last.', inputSchema: noInput },
        canExecute: () => this.undone().length > 0,
        execute: () => {
          const step = this.take(this.undone, this.done);
          if (step) this.runtime.transactions.commit(step, { origin: 'history', label: 'redo' });
        },
      }),
      keymap.bind({ keyCode: 'Mod+z', command: 'history.undo' }),
      keymap.bind({ keyCode: 'Mod+Shift+z', command: 'history.redo' }),
    ];
    inject(DestroyRef).onDestroy(() => {
      for (const end of ends) end();
    });
  }

  /** Moves the last step from one stack to the other. */
  private take(from: typeof this.done, to: typeof this.done): CommittedTransaction | undefined {
    const step = from().at(-1);
    if (!step) return undefined;
    from.update((steps) => steps.slice(0, -1));
    to.update((steps) => [...steps, step]);
    return step;
  }
}
