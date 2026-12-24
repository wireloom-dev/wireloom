import { DestroyRef, inject } from '@angular/core';
import type { ErrorCode } from '@wireloom/kernel';
import { FlowClock, FlowDiagnostics } from '../../contracts';
import type { Unregister } from '../../types';
import { injectLazy } from '../../utils/inject-lazy';
import { onServer } from '../../utils/is-browser';
import { noop } from '../../utils/noop';

/** What is wrong with an edge. */
export interface EdgeProblem {
  readonly code: ErrorCode | (string & {});
  readonly message: string;
}

/**
 * Reports broken edges in the next frame, if they are still broken then. In a template an edge can come
 * before its nodes and go after them, and a report runs code of the application, which has no place in a
 * `computed`. The server asks for no frame, and the browser reports the problem after it took over.
 */
export class EdgeProblems {
  private readonly clock = injectLazy(FlowClock);
  private readonly diagnostics = injectLazy(FlowDiagnostics);
  private readonly suspects = new Set<string>();
  private cancel: Unregister | undefined;

  /** @param find - looks at an edge again */
  constructor(private readonly find: (id: string) => EdgeProblem | undefined) {
    inject(DestroyRef).onDestroy(() => {
      this.clear();
    });
    onServer(() => {
      this.suspect = noop;
    });
  }

  /** Looks at an edge in the next frame. */
  suspect(id: string): void {
    this.suspects.add(id);
    this.cancel ??= this.clock().frame(() => {
      const ids = [...this.suspects];
      this.clear();
      for (const suspect of ids) {
        const problem = this.find(suspect);
        if (problem) this.report(problem);
      }
    });
  }

  /** Reports a problem that will not go away by itself. The same one is reported once per flow. */
  report({ code, message }: EdgeProblem): void {
    this.diagnostics().report(code, message);
  }

  /** Forgets what waits for the next frame. */
  clear(): void {
    this.cancel?.();
    this.cancel = undefined;
    this.suspects.clear();
  }
}
