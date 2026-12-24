import { nextRun, noRun } from './run-state';
import type { AgUi, AgUiEvent, AgUiToolMessage } from './public-api';

/*
 * The types of `@ag-ui/core` 1.0, copied by hand from its documentation, as far as they concern us. That they fit ours
 * is checked by the compiler; the package is no dependency.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- these are the types of somebody else */
enum EventType {
  RUN_STARTED = 'RUN_STARTED',
  TOOL_CALL_START = 'TOOL_CALL_START',
  STATE_DELTA = 'STATE_DELTA',
}
interface BaseEvent {
  type: EventType;
  timestamp?: number | undefined;
  rawEvent?: any;
}
interface RunStartedEvent extends BaseEvent {
  type: EventType.RUN_STARTED;
  threadId: string;
  runId: string;
  parentRunId?: string | undefined;
}
interface ToolCallStartEvent extends BaseEvent {
  type: EventType.TOOL_CALL_START;
  toolCallId: string;
  toolCallName: string;
}
interface StateDeltaEvent extends BaseEvent {
  type: EventType.STATE_DELTA;
  delta: any[];
}
interface RunAgentInput {
  state: any;
  messages: { id: string; role: 'tool'; toolCallId: string; content: string; error?: string | undefined }[];
  tools: { name: string; description: string; parameters: any }[];
  context: { description: string; value: string }[];
}
/* eslint-enable @typescript-eslint/no-explicit-any */

it('takes the events of @ag-ui/core, and gives what its run input takes', () => {
  const events: (BaseEvent | RunStartedEvent | ToolCallStartEvent | StateDeltaEvent)[] = [
    { type: EventType.RUN_STARTED, threadId: 't', runId: '1' },
  ];
  const fitting: readonly AgUiEvent[] = events;
  expect(fitting.reduce(nextRun, noRun).status).toBe('running');

  const inputOf = (
    agUi: Pick<AgUi, 'tools' | 'context' | 'state'>,
    answers: readonly AgUiToolMessage[],
  ): RunAgentInput => ({
    state: agUi.state(),
    messages: [...answers],
    tools: [...agUi.tools()],
    context: [...agUi.context()],
  });
  // The compiler has checked it.
  expect(inputOf).toBeTypeOf('function');
});
