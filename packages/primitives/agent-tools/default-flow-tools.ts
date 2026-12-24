import { signal } from '@angular/core';
import type { FlowToolResult } from '@wireloom/kernel';
import { FlowTools, type FlowTool } from '@wireloom/primitives';

/** Stub of WP-195: an agent finds nothing. */
export class DefaultFlowTools extends FlowTools {
  override readonly tools = signal<readonly FlowTool[]>([]).asReadonly();

  override call(name: string): Promise<FlowToolResult> {
    return Promise.resolve({ ok: false, error: { code: 'unknown-tool', message: `There is no tool "${name}".` } });
  }
}
