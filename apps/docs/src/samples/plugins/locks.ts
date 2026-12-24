import { DestroyRef, Directive, inject, input } from '@angular/core';
import { injectFlowRuntime } from '@wireloom/core';

/** Nothing moves, removes or connects the nodes with these ids. */
@Directive({ selector: 'wire-loom[appLocked], [wlFlow][appLocked]' })
export class Locked {
  readonly appLocked = input.required<readonly string[]>();

  constructor() {
    const { transactions } = injectFlowRuntime();
    const isLocked = (id: string) => this.appLocked().includes(id);
    const ends = [
      // A guard is asked before an action starts, and says yes or no.
      transactions.guard({
        canConnect: ({ source, target }) => !isLocked(source) && !isLocked(target),
        beforeDelete: ({ nodes, edges }) => ({ nodes: nodes.filter(({ id }) => !isLocked(id)), edges }),
      }),
      // An interceptor sees every change, whoever made it, and rewrites it.
      transactions.intercept((changes, next, { origin }) => {
        // What a history or another user did has been through here once.
        if (origin === 'history' || origin === 'remote') next(changes);
        else {
          const nodeChanges = changes.nodeChanges.filter(({ type, id }) => type !== 'position' || !isLocked(id));
          next({ ...changes, nodeChanges });
        }
      }),
    ];
    inject(DestroyRef).onDestroy(() => {
      for (const end of ends) end();
    });
  }
}
