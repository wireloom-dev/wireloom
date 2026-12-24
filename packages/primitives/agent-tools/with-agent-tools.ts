import { AGENT_TOOLS, type AgentTools, type WireloomFeature } from '@wireloom/primitives';
import { AGENT_TOOL_OPTIONS, type AgentToolOptions } from './agent-tool-options';
import { DefaultFlowTools } from './default-flow-tools';
import { describeCommand } from './describe-command';

const agentTools: AgentTools = { create: () => new DefaultFlowTools(), describe: describeCommand };

/**
 * Lets agents use the flow. Without it there are no tools.
 *
 * @param options - which commands, what an agent sees, and who is asked
 *
 * @example
 * ```ts
 * provideWireloom(withAgentTools({ expose: ['viewport.fitView'] }));
 * ```
 */
export function withAgentTools(options: AgentToolOptions = {}): WireloomFeature {
  return {
    providers: [
      { provide: AGENT_TOOL_OPTIONS, useValue: options },
      { provide: AGENT_TOOLS, useValue: agentTools },
    ],
  };
}
