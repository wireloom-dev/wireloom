import type { AgUiEvent } from '@wireloom/plugins/ag-ui';

/*
 * An event stream without an agent. An application gets the same events from its own, for example with the
 * `HttpAgent` of `@ag-ui/client`: no model and no network here.
 */

/** An event, with the field of a text message that is for the application and not for the flow. */
export type StreamEvent = AgUiEvent & { readonly messageId?: string };

/** The start of a run. `resume` answers what the last one was interrupted for. */
export const runStarted = (runId: string, resume?: readonly object[]): StreamEvent => ({
  type: 'RUN_STARTED',
  threadId: 'thread',
  runId,
  input: { ...(resume && { resume }) },
});

/** The end of a run. */
export const runFinished = (runId: string, outcome: object = { type: 'success' }): StreamEvent => ({
  type: 'RUN_FINISHED',
  threadId: 'thread',
  runId,
  outcome,
});

/** Something the agent says, in two pieces. */
export function says(messageId: string, text: string): StreamEvent[] {
  const half = Math.ceil(text.length / 2);
  return [
    { type: 'TEXT_MESSAGE_START', messageId },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text.slice(0, half) },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text.slice(half) },
    { type: 'TEXT_MESSAGE_END', messageId },
  ];
}

/** A tool call, whose arguments come in pieces as a model writes them. */
export function calls(toolCallId: string, toolCallName: string, input: object): StreamEvent[] {
  const pieces = JSON.stringify(input).match(/.{1,20}/gs) ?? [];
  return [
    { type: 'TOOL_CALL_START', toolCallId, toolCallName },
    ...pieces.map((delta) => ({ type: 'TOOL_CALL_ARGS', toolCallId, delta })),
    { type: 'TOOL_CALL_END', toolCallId },
  ];
}

/** The events one after the other, with a pause before each. */
export async function* stream(events: Iterable<StreamEvent>, pause = 30): AsyncGenerator<StreamEvent, void> {
  for (const event of events) {
    await new Promise((resolve) => setTimeout(resolve, pause));
    yield event;
  }
}
