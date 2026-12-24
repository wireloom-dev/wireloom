import { signal } from '@angular/core';
import type { FlowToolResult } from '@wireloom/kernel';
import { FlowTools } from '../contracts';
import type { FlowTool } from '../types';

/** The tools of a flow without `withAgentTools()`: an agent finds nothing. */
export class NoFlowTools extends FlowTools {
  override readonly tools = signal<readonly FlowTool[]>([]).asReadonly();

  override call(name: string): Promise<FlowToolResult> {
    return Promise.resolve({ ok: false, error: { code: 'unknown-tool', message: `There is no tool "${name}".` } });
  }
}
