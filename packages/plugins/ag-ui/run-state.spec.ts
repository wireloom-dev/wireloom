import type { AgUiEvent } from './ag-ui-event';
import { cancelRun, nextRun, noRun, stepsByNode, type RunState } from './run-state';

const play = (events: readonly AgUiEvent[], from: RunState = noRun): RunState => events.reduce(nextRun, from);
const start = (runId = '1', more: object = {}): AgUiEvent => ({ type: 'RUN_STARTED', threadId: 't', runId, ...more });
const finish = (outcome?: object, runId = '1'): AgUiEvent => ({ type: 'RUN_FINISHED', runId, outcome });
const step = (stepName: string, subagentRunId?: string): AgUiEvent => ({
  type: 'STEP_STARTED',
  stepName,
  subagentRunId,
});
const done = (stepName: string, subagentRunId?: string): AgUiEvent => ({
  type: 'STEP_FINISHED',
  stepName,
  subagentRunId,
});
const interrupt = finish({ type: 'interrupt', interrupts: [{ id: 'i', reason: 'approval', message: 'Ship it?' }] });
const statuses = ({ steps }: RunState) => steps.map(({ name, status }) => `${name} ${status}`);

describe('the run', () => {
  it('runs, finishes, and starts again without what was', () => {
    const running = play([start(), step('a'), done('a'), step('b')]);
    expect(running.status).toBe('running');
    expect(statuses(running)).toEqual(['a finished', 'b running']);
    const finished = play([finish({ type: 'success' })], running);
    expect(finished.status).toBe('finished');
    expect(statuses(finished)).toEqual(['a finished', 'b finished']);
    expect(play([start('2')], finished)).toMatchObject({ status: 'running', steps: [] });
    expect(play([start('2')], running)).toMatchObject({ status: 'running', steps: [] });
  });

  it('fails with the words of the agent, also before it has started', () => {
    const error: AgUiEvent = { type: 'RUN_ERROR', message: 'No credit', code: 'quota' };
    const failed = play([start(), step('a'), error]);
    expect(failed).toMatchObject({ status: 'failed', error: { message: 'No credit', code: 'quota' } });
    expect(statuses(failed)).toEqual(['a failed']);
    expect(play([{ type: 'RUN_ERROR' }])).toMatchObject({ status: 'failed', error: { message: '' } });
    expect(play([start('2')], failed).error).toBeUndefined();
  });

  it('is interrupted with its questions, and goes on where it was when it is resumed', () => {
    const waiting = play([start(), step('a'), done('a'), step('b'), interrupt]);
    expect(waiting.status).toBe('interrupted');
    expect(waiting.interrupts).toEqual([{ id: 'i', reason: 'approval', message: 'Ship it?' }]);
    expect(statuses(waiting)).toEqual(['a finished', 'b interrupted']);
    for (const input of [undefined, { resume: [{ interruptId: 'i', status: 'resolved' }] }]) {
      const resumed = play([start('2', { input })], waiting);
      expect(resumed).toMatchObject({ status: 'running', interrupts: [] });
      expect(statuses(resumed)).toEqual(['a finished', 'b running']);
    }
    for (const goesOn of [[done('b')], [step('b'), done('b')]]) {
      expect(statuses(play([start('2'), ...goesOn], waiting))).toEqual(['a finished', 'b finished']);
    }
    // The user has asked for something else.
    expect(play([start('2', { input: { messages: [] } })], waiting).steps).toEqual([]);
  });

  it('reads interrupts as what an agent sent: anything', () => {
    const outcome = {
      type: 'interrupt',
      interrupts: [null, 7, {}, { id: 'x', toolCallId: 'c', responseSchema: { type: 'string' }, message: 1 }],
    };
    expect(play([start(), finish(outcome)]).interrupts).toEqual([
      { id: 'x', reason: '', toolCallId: 'c', responseSchema: { type: 'string' } },
    ]);
    expect(play([start(), finish({ type: 'interrupt', interrupts: 'x' })])).toMatchObject({
      status: 'interrupted',
      interrupts: [],
    });
  });

  it('counts steps with the same name, and tells the ones of a sub-agent apart', () => {
    const both = play([start(), step('a'), step('a'), step('a', 's'), done('a')]);
    expect(both.steps).toMatchObject([
      { name: 'a', status: 'running' },
      { name: 'a', status: 'running', agentId: 's' },
    ]);
    expect(statuses(play([done('a')], both))).toEqual(['a finished', 'a running']);
    expect(statuses(play([done('a'), step('a')], both))).toEqual(['a running', 'a running']);
  });

  it.each([
    ['SUBAGENT_FINISHED', undefined, 'finished'],
    ['SUBAGENT_FINISHED', { type: 'suspended' }, 'interrupted'],
    ['SUBAGENT_ERROR', undefined, 'failed'],
  ])('ends a sub-agent and its steps with %s %j', (type, outcome, status) => {
    const agent: AgUiEvent = { type: 'SUBAGENT_STARTED', subagentRunId: 's', name: 'Researcher' };
    const state = play([start(), agent, step('a'), step('b', 's'), { type, subagentRunId: 's', outcome }]);
    expect(state.agents).toEqual([{ id: 's', name: 'Researcher', status }]);
    expect(statuses(state)).toEqual(['a running', `b ${status}`]);
    expect(play([agent], state).agents).toMatchObject([{ status: 'running' }]);
  });

  it('can be given up, and has nothing to give up when it is over', () => {
    const cancelled = cancelRun(play([start(), step('a')]));
    expect(cancelled.status).toBe('cancelled');
    expect(statuses(cancelled)).toEqual(['a cancelled']);
    expect(cancelRun(cancelled)).toBe(cancelled);
    expect(cancelRun(noRun)).toBe(noRun);
    expect(play([start(), step('a'), finish({ type: 'cancelled' })]).status).toBe('cancelled');
  });

  it.each<[string, AgUiEvent[], AgUiEvent]>([
    ['an end without a start', [], finish()],
    ['the end of another run', [start()], finish(undefined, '2')],
    ['a second start of the same run', [start(), step('a')], start()],
    ['a step outside of a run', [], step('a')],
    ['the end of a step that has not started', [start()], done('a')],
    ['the end of a step that has ended', [start(), step('a'), done('a')], done('a')],
    ['a step without a name', [start()], { type: 'STEP_STARTED' }],
    ['a step whose name is no text', [start()], { type: 'STEP_STARTED', stepName: { toString: 1 } }],
    ['a sub-agent without an id', [start()], { type: 'SUBAGENT_STARTED' }],
    ['the end of a sub-agent without an id', [start()], { type: 'SUBAGENT_ERROR' }],
    ['a type nobody knows', [start()], { type: '__proto__' }],
  ])('is not changed by %s', (_, events, event) => {
    const before = play(events);
    expect(nextRun(before, event)).toBe(before);
  });

  it('keeps a thousand steps and sub-agents, and no more', () => {
    const many = Array.from({ length: 1_200 }, (_, index) => String(index));
    const state = play([start(), ...many.flatMap((id) => [step(id), { type: 'SUBAGENT_STARTED', subagentRunId: id }])]);
    expect([state.steps.length, state.agents.length]).toEqual([1_000, 1_000]);
  });
});

describe('stepsByNode()', () => {
  const { steps } = play([start(), step('read'), done('read'), step('write'), step('check', 's')]);

  it('takes the names from a record, and not from its prototype', () => {
    expect([...stepsByNode(steps, { read: 'n1', write: 'n2' })]).toEqual([
      ['n1', 'finished'],
      ['n2', 'running'],
    ]);
    expect(stepsByNode([{ name: 'toString', status: 'running' }], {}).size).toBe(0);
  });

  it('asks a function, and shows the most urgent of several steps', () => {
    const nodeOf = vi.fn(({ agentId }: { agentId?: string }) => (agentId ? null : 'n'));
    expect([...stepsByNode(steps, nodeOf)]).toEqual([['n', 'running']]);
    expect(nodeOf).toHaveBeenCalledTimes(3);
    const all = ['finished', 'cancelled', 'interrupted', 'running', 'failed'] as const;
    for (const [index, status] of all.entries()) {
      const some = all.slice(0, index + 1).map((each) => ({ name: each, status: each }));
      expect(stepsByNode(some, () => 'n').get('n')).toBe(status);
      expect(stepsByNode(some.reverse(), () => 'n').get('n')).toBe(status);
    }
  });
});
