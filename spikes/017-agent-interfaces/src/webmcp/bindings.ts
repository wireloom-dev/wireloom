// The two candidates for the one binding file of ADR-0017 section 6.
import { declareExperimentalWebMcpTool, DestroyRef, runInInjectionContext, type Injector } from '@angular/core';
import { annotations, detectWebMcp, type WebMcpTool } from './detect';

export interface WebMcpBinding {
  readonly name: 'direct' | 'angular';
  available(): boolean;
  /** Registers until the injector is destroyed; rejects when the browser refuses the tool. */
  register(tool: WebMcpTool, injector: Injector): Promise<void>;
}

export const directBinding: WebMcpBinding = {
  name: 'direct',
  available: () => detectWebMcp() !== null,
  async register(tool, injector) {
    const api = detectWebMcp();
    if (!api) return;
    const end = new AbortController();
    injector.get(DestroyRef).onDestroy(() => end.abort());
    const execute: WebMcpTool['execute'] = (input, client) => {
      const signal = client ? AbortSignal.any([end.signal, client]) : end.signal;
      // A call can be queued in the browser before the abort arrives: the injector is gone then.
      return end.signal.aborted
        ? tool.execute(input, signal)
        : runInInjectionContext(injector, () => tool.execute(input, signal));
    };
    try {
      await api.register({ ...tool, execute }, end.signal);
    } catch (error) {
      if (!end.signal.aborted) throw error;
    }
  },
};

export const angularBinding: WebMcpBinding = {
  name: 'angular',
  // Angular 22.3 looks for `document.modelContext` and `navigator.modelContext` only, never `toolManager`.
  available: () => detectWebMcp()?.shape === 'model-context',
  async register(tool, injector) {
    await declareExperimentalWebMcpTool(
      {
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: annotations(tool),
        execute: (input, client) => tool.execute(input, client.signal) as object,
      },
      injector,
    );
  },
};
