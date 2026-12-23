// A fixed script instead of a model and a network.
import { AbstractAgent, EventType, type BaseEvent, type RunAgentInput } from '@ag-ui/client';
import { from, type Observable } from 'rxjs';

export type Script = (input: RunAgentInput) => Record<string, unknown>[];

export const toolCall = (toolCallId: string, toolCallName: string, args: string): Record<string, unknown>[] => [
  { type: EventType.TOOL_CALL_START, toolCallId, toolCallName },
  // In two pieces, as a model streams it.
  { type: EventType.TOOL_CALL_ARGS, toolCallId, delta: args.slice(0, 5) },
  { type: EventType.TOOL_CALL_ARGS, toolCallId, delta: args.slice(5) },
  { type: EventType.TOOL_CALL_END, toolCallId },
];

export class ScriptedAgent extends AbstractAgent {
  readonly inputs: RunAgentInput[] = [];

  constructor(private readonly script: Script[]) {
    super();
  }

  run(input: RunAgentInput): Observable<BaseEvent> {
    const events = this.script[this.inputs.length]?.(input) ?? [];
    this.inputs.push(structuredClone(input));
    const ids = { threadId: input.threadId, runId: input.runId };
    return from([
      { type: EventType.RUN_STARTED, ...ids },
      ...events,
      { type: EventType.RUN_FINISHED, ...ids },
    ] as BaseEvent[]);
  }
}
