import { inject } from '@angular/core';
import type { ErrorCode } from '@wireloom/kernel';
import { FlowDiagnostics, FlowEvents, FlowOptions } from '../contracts';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** Reports to `(flowError)`, and in development to the console. */
export class DefaultFlowDiagnostics extends FlowDiagnostics {
  private readonly events = inject(FlowEvents);
  private readonly options = inject(FlowOptions);
  private readonly reported = new Set<string>();

  override report(code: ErrorCode | (string & {}), message: string): void {
    const problem = `${code}: ${message}`;
    if (this.reported.has(problem)) return;
    this.reported.add(problem);
    // One handler is the output of the flow, and nobody can tell whether the application listens to it.
    if (ngDevMode && this.events.handlers('flowError') < 2) console.warn(`[Wireloom] ${problem}`);
    this.events.emit('flowError', { code, message });
  }

  override log(topic: string, ...details: unknown[]): void {
    if (ngDevMode && this.options.get('debug')()) console.log(`[Wireloom] ${topic}`, ...details);
  }

  /** The next flow in this scope reports everything again. */
  forget(): void {
    this.reported.clear();
  }
}
