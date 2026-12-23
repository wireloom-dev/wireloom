import type { Injector } from '@angular/core';
import type { FlowTools } from '../tools/contract';
import type { WebMcpBinding } from './bindings';

export interface WebMcpReport {
  readonly code: 'webmcp-unsupported' | 'webmcp-registration-failed';
  readonly message: string;
}

/** The whole adapter: names, shapes and lifecycle. Client only. */
export async function exposeToWebMcp(
  tools: FlowTools,
  binding: WebMcpBinding,
  injector: Injector,
  report: (entry: WebMcpReport) => void,
): Promise<number> {
  if (!binding.available()) {
    report({ code: 'webmcp-unsupported', message: 'This browser has no WebMCP: the tools are not registered.' });
    return 0;
  }
  const results = await Promise.all(
    tools.tools().map(async (tool) => {
      try {
        await binding.register(
          { ...tool, execute: (input, signal) => tools.call(tool.name, input, signal ? { signal } : {}) },
          injector,
        );
        return 1;
      } catch (error) {
        // The browser rejects a duplicate name; the first registration stays.
        report({ code: 'webmcp-registration-failed', message: `${tool.name}: ${(error as Error).message}` });
        return 0;
      }
    }),
  );
  return results.reduce<number>((sum, n) => sum + n, 0);
}
