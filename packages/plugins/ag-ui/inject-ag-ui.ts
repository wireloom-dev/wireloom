import { DestroyRef, computed, inject, untracked } from '@angular/core';
import { toolRefusal, type FlowToolResult } from '@wireloom/kernel';
import { injectFlowRuntime } from '@wireloom/primitives';
import { AGENT_TOOL_OPTIONS, type AgentToolOptions } from '@wireloom/primitives/agent-tools';
import type { AgUi, AgUiRun } from './ag-ui';
import { fieldOf, type AgUiContext, type AgUiEvent, type AgUiToolMessage } from './ag-ui-event';
import { describeSelection, describeViewport } from './describe-flow';
import { cancelRun, nextRun, stepsByNode, type AgUiStep, type RunState } from './run-state';
import { Runs, type FlowRun } from './runs';
import { SharedState } from './shared-state';
import { ToolCalls, type CompleteCall } from './tool-calls';

/**
 * The bridge between the flow the caller is inside and an agent that speaks AG-UI. It works wherever `injectFlow()`
 * does. The flow needs `withAgentTools()`, which says what agents may see and do; without it there are no tools and no
 * state, and nothing an agent sends changes anything.
 *
 * Tool calls and questions belong to the caller: when it is destroyed, they end.
 *
 * @throws when there is no flow around the caller, with the message of error 001
 *
 * @example
 * ```ts
 * class Copilot {
 *   private readonly agUi = injectAgUi();
 *
 *   async run(messages: Message[]) {
 *     const input = { messages, tools: this.agUi.tools(), context: this.agUi.context(), state: this.agUi.state() };
 *     const answers = [];
 *     for await (const event of connect(input)) answers.push(this.agUi.handle(event));
 *     return (await Promise.all(answers)).flat();
 *   }
 * }
 * ```
 */
export function injectAgUi(): AgUi {
  return new AgUiBridge();
}

class AgUiBridge implements AgUi {
  private readonly runtime = injectFlowRuntime();
  private readonly options = inject(AGENT_TOOL_OPTIONS, { optional: true });
  private readonly shared = new SharedState();
  private readonly flowRun: FlowRun = inject(Runs).of(this.runtime.commands);
  private readonly calls = new ToolCalls();
  /** Ends what waits for an answer. A new one with every run that is given up. */
  private ends = new AbortController();
  private isGone = false;
  /** Whether the events of a run that was given up may still arrive. */
  private isCancelled = false;
  /** The changes of the state, one after the other. */
  private changes: Promise<void> = Promise.resolve();

  readonly tools = computed(() =>
    this.runtime.tools
      .tools()
      .map(({ name, description, inputSchema }) => ({ name, description, parameters: inputSchema })),
  );
  readonly context = computed(() => this.describe());
  readonly state = this.shared.state;
  readonly refused = this.flowRun.refused.asReadonly();
  readonly run = runOf(this.flowRun);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.isGone = true;
      this.ends.abort();
      this.calls.drop();
    });
  }

  async handle(event: AgUiEvent): Promise<readonly AgUiToolMessage[]> {
    // Read once: from here on it is a text, whatever the stream gives.
    const type = fieldOf(event, 'type');
    if (typeof type !== 'string') return [];
    if (type === 'RUN_STARTED') this.isCancelled = false;
    if (this.isCancelled) return [];

    this.flowRun.state.update((state) => nextRun(state, event));
    if (type === 'RUN_ERROR') this.endWaiting();
    const { signal } = this.ends;
    // What the agent changed before it made the call is there when the call runs.
    const { changes } = this;
    if (type === 'STATE_SNAPSHOT' || type === 'STATE_DELTA') this.changeState(type, event);
    const own = this.calls.next(event).filter(({ name }) => this.isTool(name));
    const messages = Promise.all(
      own.map(async (call) => {
        await changes;
        return toMessage(call, await this.answer(call, signal));
      }),
    );
    if (type === 'STATE_SNAPSHOT' || type === 'STATE_DELTA') await this.changes;
    return messages;
  }

  cancel(): void {
    this.isCancelled = true;
    this.flowRun.state.update(cancelRun);
    this.endWaiting();
    this.calls.drop();
  }

  private endWaiting(): void {
    this.ends.abort();
    this.ends = new AbortController();
    if (this.isGone) this.ends.abort();
  }

  /** Whether a call is for this flow. The application may have other tools, and other flows with a prefix. */
  private isTool(name: string): boolean {
    const { options } = this;
    if (!options) return false;
    return untracked(() => this.runtime.commands.list()).some(({ id, tool }) => tool && nameOf(id, options) === name);
  }

  private answer(
    { name, text, isBroken }: CompleteCall,
    signal: AbortSignal,
  ): FlowToolResult | Promise<FlowToolResult> {
    if (this.isGone) return toolRefusal('unavailable', 'The diagram was closed. Nothing was changed.');
    if (isBroken) {
      return toolRefusal('invalid-input', 'Two calls had the same id, and nothing was run. Call the tool again.');
    }
    // A model that has nothing to say about a tool without parameters often sends no text at all.
    return this.runtime.tools.call(name, text.trim() === '' ? '{}' : text, { signal });
  }

  private changeState(type: 'STATE_SNAPSHOT' | 'STATE_DELTA', event: AgUiEvent): void {
    const { signal } = this.ends;
    this.changes = this.changes.then(async () => {
      const refusal =
        type === 'STATE_DELTA'
          ? await this.shared.patch(fieldOf(event, 'delta'), signal)
          : await this.shared.replace(fieldOf(event, 'snapshot'), signal);
      this.flowRun.refused.set(refusal);
    });
  }

  private describe(): readonly AgUiContext[] {
    const { selection, viewport } = this.runtime;
    const seen = (kind: 'nodes' | 'edges', ids: readonly string[]) => ids.filter((id) => this.shared.isSeen(kind, id));
    return [
      ...(this.shared.tool('selection.get')
        ? [describeSelection(seen('nodes', selection.nodeIds()), seen('edges', selection.edgeIds()))]
        : []),
      ...(this.shared.tool('viewport.get') ? [describeViewport(viewport.viewport(), viewport.size())] : []),
    ];
  }
}

/** The name of the tool of a command, `undefined` when it is not exposed. As `FlowTools` makes it. */
function nameOf(id: string, { expose, prefix = '' }: AgentToolOptions): string | undefined {
  return !expose || expose.includes(id) ? prefix + id.replaceAll('.', '_') : undefined;
}

function toMessage({ id }: CompleteCall, answer: FlowToolResult): AgUiToolMessage {
  return {
    id: `${id}-result`,
    role: 'tool',
    toolCallId: id,
    content: JSON.stringify(answer),
    ...(!answer.ok && { error: answer.error.message }),
  };
}

function runOf({ state }: FlowRun): AgUiRun {
  const read = <Key extends keyof RunState>(key: Key) => computed(() => state()[key]);
  // Without the counter, and the same step as long as nothing about it has changed.
  const shown = new WeakMap<object, AgUiStep>();
  const steps = computed(() =>
    state().steps.map((step) => {
      const { name, status, agentId } = step;
      const known = shown.get(step) ?? { name, status, ...(agentId !== undefined && { agentId }) };
      shown.set(step, known);
      return known;
    }),
  );
  return {
    status: read('status'),
    steps,
    agents: read('agents'),
    interrupts: read('interrupts'),
    error: read('error'),
    nodes: (nodeOf) =>
      computed(() => stepsByNode(steps(), nodeOf), {
        equal: (a, b) => a.size === b.size && [...a].every(([id, status]) => b.get(id) === status),
      }),
  };
}
