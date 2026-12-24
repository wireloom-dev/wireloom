import { fieldOf, textOf, type AgUiEvent } from './ag-ui-event';

/** Where a run is. `idle` is before the first one. */
export type AgUiRunStatus = 'idle' | 'running' | 'interrupted' | 'finished' | 'failed' | 'cancelled';

/** Where a step or a sub-agent is. `interrupted` waits for an answer of the user. */
export type AgUiStepStatus = 'running' | 'interrupted' | 'finished' | 'failed' | 'cancelled';

/** A step of the run. Steps with the same name are one step, for the agent itself and for each of its sub-agents. */
export interface AgUiStep {
  /** The name the agent gives it. */
  readonly name: string;
  /** It runs as long as one step with this name does. */
  readonly status: AgUiStepStatus;
  /** The id of the sub-agent whose step it is. */
  readonly agentId?: string;
}

/** A sub-agent of the run. */
export interface AgUiAgent {
  /** The id of its own run. */
  readonly id: string;
  /** Its name. */
  readonly name: string;
  /** Where it is. */
  readonly status: AgUiStepStatus;
}

/** Why a run failed, in the words of the agent. */
export interface AgUiRunError {
  /** For people. It is text of the agent. */
  readonly message: string;
  /** For programs. */
  readonly code?: string;
}

/** A question the agent has stopped for. The next run input answers it in `resume`. */
export interface AgUiInterrupt {
  /** The id, for `interruptId` of the answer. */
  readonly id: string;
  /** What kind of question it is. */
  readonly reason: string;
  /** The question, in the words of the agent. */
  readonly message?: string;
  /** The tool call it is about. */
  readonly toolCallId?: string;
  /** The JSON Schema of the answer. It is not checked. */
  readonly responseSchema?: unknown;
}

interface OpenStep extends AgUiStep {
  /** How many steps with this name have started and not finished. */
  readonly open: number;
}

/** Everything known of a run. */
export interface RunState {
  readonly status: AgUiRunStatus;
  readonly id?: string | undefined;
  readonly steps: readonly OpenStep[];
  readonly agents: readonly AgUiAgent[];
  readonly interrupts: readonly AgUiInterrupt[];
  readonly error?: AgUiRunError | undefined;
}

export const noRun: RunState = { status: 'idle', steps: [], agents: [], interrupts: [] };

/** How many steps, sub-agents and interrupts are kept. A stream has no end of its own. */
const maxEntries = 1_000;

const isOpen = ({ status }: { readonly status: AgUiStepStatus }): boolean =>
  status === 'running' || status === 'interrupted';

const replaceAt = <Entry>(list: readonly Entry[], index: number, entry: Entry): readonly Entry[] =>
  list.map((other, at) => (at === index ? entry : other));

/** Ends what is open, all of it or what belongs to one sub-agent. */
function end(state: RunState, status: AgUiStepStatus, agentId?: string): Pick<RunState, 'steps' | 'agents'> {
  const isMeant = (id: string | undefined): boolean => agentId === undefined || id === agentId;
  return {
    steps: state.steps.map((step) => (isOpen(step) && isMeant(step.agentId) ? { ...step, status, open: 0 } : step)),
    agents: state.agents.map((agent) => (isOpen(agent) && isMeant(agent.id) ? { ...agent, status } : agent)),
  };
}

function interruptsOf(outcome: unknown): readonly AgUiInterrupt[] {
  const list = fieldOf(outcome, 'interrupts');
  if (!Array.isArray(list)) return [];
  return (list as readonly unknown[]).slice(0, maxEntries).flatMap((entry) => {
    const id = textOf(entry, 'id');
    if (id === undefined) return [];
    const [message, toolCallId] = [textOf(entry, 'message'), textOf(entry, 'toolCallId')];
    const responseSchema = fieldOf(entry, 'responseSchema');
    return [
      {
        id,
        reason: textOf(entry, 'reason') ?? '',
        ...(message !== undefined && { message }),
        ...(toolCallId !== undefined && { toolCallId }),
        ...(responseSchema !== undefined && { responseSchema }),
      },
    ];
  });
}

function started(state: RunState, event: AgUiEvent): RunState {
  const id = textOf(event, 'runId');
  if (state.status === 'running' && id === state.id) return state;
  const input = fieldOf(event, 'input');
  const resumes = state.status === 'interrupted' && (input === undefined || fieldOf(input, 'resume') !== undefined);
  if (!resumes) return { ...noRun, status: 'running', id };
  const again = <Entry extends { readonly status: AgUiStepStatus }>(entry: Entry): Entry =>
    entry.status === 'interrupted' ? { ...entry, status: 'running' } : entry;
  return { status: 'running', id, interrupts: [], steps: state.steps.map(again), agents: state.agents.map(again) };
}

function finished(state: RunState, event: AgUiEvent): RunState {
  const id = textOf(event, 'runId');
  if (state.status !== 'running' || (id !== undefined && state.id !== undefined && id !== state.id)) return state;
  const outcome = fieldOf(event, 'outcome');
  const type = textOf(outcome, 'type');
  if (type === 'interrupt') {
    return { ...state, ...end(state, 'interrupted'), status: 'interrupted', interrupts: interruptsOf(outcome) };
  }
  const status = type === 'cancelled' ? 'cancelled' : 'finished';
  return { ...state, ...end(state, status), status };
}

function stepped(state: RunState, event: AgUiEvent, by: 1 | -1): RunState {
  const name = textOf(event, 'stepName');
  if (state.status !== 'running' || name === undefined) return state;
  const agentId = textOf(event, 'subagentRunId');
  const index = state.steps.findIndex((step) => step.name === name && step.agentId === agentId);
  const step = state.steps[index];
  if (!step) {
    if (by < 0 || state.steps.length >= maxEntries) return state;
    const added: OpenStep = { name, status: 'running', open: 1, ...(agentId !== undefined && { agentId }) };
    return { ...state, steps: [...state.steps, added] };
  }
  if (by < 0 && !isOpen(step)) return state;
  // A step that was interrupted runs again with a count of zero: a resumed agent may start it once more, or go on
  // with it and only finish it.
  const open = Math.max(0, step.open + by);
  return {
    ...state,
    steps: replaceAt(state.steps, index, { ...step, open, status: open > 0 ? 'running' : 'finished' }),
  };
}

function agentStarted(state: RunState, event: AgUiEvent): RunState {
  const id = textOf(event, 'subagentRunId');
  if (state.status !== 'running' || id === undefined) return state;
  const agent: AgUiAgent = { id, name: textOf(event, 'name') ?? '', status: 'running' };
  const index = state.agents.findIndex((other) => other.id === id);
  if (index >= 0) return { ...state, agents: replaceAt(state.agents, index, agent) };
  return state.agents.length < maxEntries ? { ...state, agents: [...state.agents, agent] } : state;
}

function agentEnded(state: RunState, event: AgUiEvent, status: AgUiStepStatus): RunState {
  const id = textOf(event, 'subagentRunId');
  return state.status === 'running' && id !== undefined ? { ...state, ...end(state, status, id) } : state;
}

function failed(state: RunState, event: AgUiEvent): RunState {
  const code = textOf(event, 'code');
  const error = { message: textOf(event, 'message') ?? '', ...(code !== undefined && { code }) };
  return { ...state, ...end(state, 'failed'), interrupts: [], status: 'failed', error };
}

/**
 * The run after an event. An event that means nothing here, or not now, gives the same object.
 *
 * @param state - the run before
 * @param event - what happened
 */
export function nextRun(state: RunState, event: AgUiEvent): RunState {
  switch (event.type) {
    case 'RUN_STARTED':
      return started(state, event);
    case 'RUN_FINISHED':
      return finished(state, event);
    case 'RUN_ERROR':
      return failed(state, event);
    case 'STEP_STARTED':
      return stepped(state, event, 1);
    case 'STEP_FINISHED':
      return stepped(state, event, -1);
    case 'SUBAGENT_STARTED':
      return agentStarted(state, event);
    case 'SUBAGENT_FINISHED':
      return agentEnded(
        state,
        event,
        textOf(fieldOf(event, 'outcome'), 'type') === 'suspended' ? 'interrupted' : 'finished',
      );
    case 'SUBAGENT_ERROR':
      return agentEnded(state, event, 'failed');
    default:
      return state;
  }
}

/** The run after the application has given it up. */
export const cancelRun = (state: RunState): RunState =>
  state.status === 'running' || state.status === 'interrupted'
    ? { ...state, ...end(state, 'cancelled'), interrupts: [], status: 'cancelled' }
    : state;

/** What a node shows when several steps are about it: the first of these that one of them has. */
const weight: readonly AgUiStepStatus[] = ['failed', 'running', 'interrupted', 'cancelled', 'finished'];

/** Which node a step is about: the node ids by the name of the step, or a function. */
export type AgUiStepNodes = Readonly<Record<string, string>> | ((step: AgUiStep) => string | null | undefined);

/**
 * The status of the nodes the steps are about.
 *
 * @param steps - the steps
 * @param nodeOf - which node a step is about
 */
export function stepsByNode(steps: readonly AgUiStep[], nodeOf: AgUiStepNodes): ReadonlyMap<string, AgUiStepStatus> {
  const nodes = new Map<string, AgUiStepStatus>();
  for (const step of steps) {
    const id = typeof nodeOf === 'function' ? nodeOf(step) : textOf(nodeOf, step.name);
    if (id == null) continue;
    const other = nodes.get(id);
    if (!other || weight.indexOf(step.status) < weight.indexOf(other)) nodes.set(id, step.status);
  }
  return nodes;
}
