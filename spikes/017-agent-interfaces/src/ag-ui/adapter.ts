// Names and shapes only: every read goes out as projected state, every write goes through FlowTools.
import type { AbstractAgent, AgentSubscriber, Tool } from '@ag-ui/client';
import type { FlowDoc } from '../flow/store';
import type { FlowToolResult, FlowTools } from '../tools/contract';
import { applyJsonPatch, type PatchOperation } from './json-patch';
import { diffState, toSharedState } from './state';

export class AgUiFlowAdapter {
  /** Answers of every state change the agent sent, applied or not. */
  readonly stateResults: FlowToolResult[] = [];

  constructor(
    private readonly agent: AbstractAgent,
    private readonly tools: FlowTools,
    private readonly document: () => FlowDoc,
    private readonly patchTool = 'graph_patch',
  ) {}

  /** The catalogue as `RunAgentInput.tools`. The patch tool stays behind the shared state. */
  runTools(): Tool[] {
    return this.tools
      .tools()
      .filter((tool) => tool.name !== this.patchTool)
      .map(({ name, description, inputSchema }) => ({ name, description, parameters: inputSchema }));
  }

  /** Runs until the agent asks for no more tools. */
  async run(maxRounds = 8): Promise<void> {
    for (let round = 0; round < maxRounds; round++) {
      const calls: { id: string; name: string; args: string }[] = [];
      const subscriber: AgentSubscriber = {
        onToolCallEndEvent: ({ event, messages }) => {
          // The client turns unparseable arguments into `{}`; read the text itself.
          for (const message of messages) {
            if (message.role !== 'assistant') continue;
            const call = message.toolCalls?.find((entry) => entry.id === event.toolCallId);
            if (call) calls.push({ id: call.id, name: call.function.name, args: call.function.arguments });
          }
        },
        // `stopPropagation`: the client would apply the change to its own copy, and on a failure
        // print the whole state to the console.
        onStateSnapshotEvent: async ({ event }) => {
          await this.change(() => event.snapshot);
          return { stopPropagation: true };
        },
        onStateDeltaEvent: async ({ event }) => {
          await this.change((current) => applyJsonPatch(current, event.delta as PatchOperation[]));
          return { stopPropagation: true };
        },
      };
      // `RunAgentInput.state` is the only way the agent learns what the flow is now.
      this.agent.setState(toSharedState(this.document()));
      await this.agent.runAgent({ tools: this.runTools() }, subscriber);
      if (!calls.length) return;
      for (const call of calls) {
        this.agent.addMessage({
          id: `result-${call.id}`,
          role: 'tool',
          toolCallId: call.id,
          content: JSON.stringify(await this.answer(call.name, call.args)),
        });
      }
    }
  }

  private async answer(name: string, args: string): Promise<FlowToolResult> {
    let input: unknown;
    try {
      input = JSON.parse(args || '{}');
    } catch {
      return { ok: false, error: { code: 'invalid-input', message: 'The arguments are not JSON.' } };
    }
    if (name === this.patchTool) return { ok: false, error: { code: 'unknown-tool', message: 'No such tool.' } };
    return this.tools.call(name, input);
  }

  /** One state event is one call of `graph.patch`: one transaction, or nothing. */
  private async change(next: (current: ReturnType<typeof toSharedState>) => unknown): Promise<void> {
    const current = toSharedState(this.document());
    let patch: unknown;
    try {
      patch = diffState(current, next(current));
    } catch (error) {
      this.stateResults.push({ ok: false, error: { code: 'rejected', message: (error as Error).message } });
      return;
    }
    this.stateResults.push(await this.tools.call(this.patchTool, patch));
  }
}
