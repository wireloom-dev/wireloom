import type { AgUiEvent } from './ag-ui-event';
import { ToolCalls } from './tool-calls';

const start = (toolCallId: string, toolCallName = 'tool'): AgUiEvent => ({
  type: 'TOOL_CALL_START',
  toolCallId,
  toolCallName,
});
const args = (toolCallId: string, delta: unknown): AgUiEvent => ({ type: 'TOOL_CALL_ARGS', toolCallId, delta });
const end = (toolCallId: string): AgUiEvent => ({ type: 'TOOL_CALL_END', toolCallId });
const chunk = (fields: Partial<AgUiEvent>): AgUiEvent => ({ type: 'TOOL_CALL_CHUNK', ...fields });

/** The calls that are complete after each event. */
const play = (calls: ToolCalls, ...events: AgUiEvent[]): string[] =>
  events.flatMap((event, index) =>
    calls.next(event).map(({ id, text, isBroken }) => `${String(index)}: ${id} ${text}${isBroken ? ' broken' : ''}`),
  );

describe('tool calls in pieces', () => {
  let calls: ToolCalls;
  beforeEach(() => {
    calls = new ToolCalls();
  });

  it('are complete at the end event, also two at once', () => {
    const events = [start('a'), args('a', '{"x"'), start('b'), args('b', '{}'), args('a', ':1}'), end('a'), end('b')];
    expect(play(calls, ...events)).toEqual(['5: a {"x":1}', '6: b {}']);
  });

  it.each<[string, AgUiEvent[]]>([
    ['an end without a start', [end('a')]],
    ['arguments without a start', [args('a', '{}'), end('a')]],
    ['a start without a name', [{ type: 'TOOL_CALL_START', toolCallId: 'a' }, end('a')]],
    ['a start without an id', [{ type: 'TOOL_CALL_START', toolCallName: 'x' }, { type: 'TOOL_CALL_END' }]],
    ['no end', [start('a'), { type: 'RUN_FINISHED' }, end('a')]],
    ['a run error', [start('a'), { type: 'RUN_ERROR' }, end('a')]],
    ['another run', [start('a'), { type: 'RUN_STARTED', runId: '2' }, end('a')]],
  ])('are no call with %s', (_, events) => {
    expect(play(calls, ...events)).toEqual([]);
  });

  it('run once for one id, until the next run', () => {
    expect(play(calls, start('a'), end('a'), end('a'), start('a'), end('a'))).toEqual(['1: a ']);
    const run = (runId: string): AgUiEvent => ({ type: 'RUN_STARTED', runId });
    expect(play(calls, run('1'), start('a'), end('a'), run('1'), start('a'), end('a'))).toEqual(['2: a ']);
    expect(play(calls, run('2'), start('a'), end('a'))).toEqual(['2: a ']);
  });

  it('are marked when a second call starts with the id of an open one', () => {
    expect(play(calls, start('a', 'read'), args('a', '{'), start('a', 'remove'), args('a', '}'), end('a'))).toEqual([
      '4: a {} broken',
    ]);
  });

  it('leave out what is no text, and keep no more than can be read', () => {
    play(calls, start('a'), args('a', 7), args('a', null));
    for (let i = 0; i < 3_000; i += 1) calls.next(args('a', 'x'.repeat(100)));
    expect(calls.next(end('a'))[0]?.text).toHaveLength(200_001);
  });

  it('are a hundred at once at most', () => {
    const ids = Array.from({ length: 150 }, (_, index) => String(index));
    play(calls, ...ids.map((id) => start(id)));
    expect(play(calls, ...ids.map(end))).toHaveLength(100);
  });
});

describe('tool calls in chunks', () => {
  const first = chunk({ toolCallId: 'a', toolCallName: 'tool', delta: '{' });

  it.each<[string, AgUiEvent]>([
    ['a text', { type: 'TEXT_MESSAGE_START' }],
    ['the end of the run', { type: 'RUN_FINISHED' }],
    ['another call', start('b')],
    ['a chunk of another call', chunk({ toolCallId: 'b', toolCallName: 'tool' })],
    ['its own end', end('a')],
  ])('are complete with %s', (_, event) => {
    expect(play(new ToolCalls(), first, chunk({ delta: '}' }), event)).toEqual(['2: a {}']);
  });

  it.each<[string, AgUiEvent]>([
    ['RAW', { type: 'RAW' }],
    ['an activity', { type: 'ACTIVITY_DELTA' }],
    ['the start of a sub-agent', { type: 'SUBAGENT_STARTED', subagentRunId: 's' }],
    ['a text of a sub-agent', { type: 'TEXT_MESSAGE_START', subagentRunId: 's' }],
    ['a chunk of a sub-agent', chunk({ subagentRunId: 's', toolCallId: 'b', toolCallName: 'x' })],
  ])('go on after %s', (_, event) => {
    expect(play(new ToolCalls(), first, event, chunk({ delta: '}' }), { type: 'STEP_STARTED' })).toEqual(['3: a {}']);
  });

  it('end with their sub-agent, and are dropped when it fails', () => {
    const own = { ...first, subagentRunId: 's' };
    expect(play(new ToolCalls(), own, { type: 'SUBAGENT_FINISHED', subagentRunId: 's' })).toEqual(['1: a {']);
    expect(play(new ToolCalls(), own, { type: 'SUBAGENT_ERROR', subagentRunId: 's' }, end('a'))).toEqual([]);
  });

  it('are nothing without an id', () => {
    expect(play(new ToolCalls(), chunk({ delta: '{}' }), end('a'))).toEqual([]);
  });
});
