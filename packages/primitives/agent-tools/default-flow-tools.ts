import {
  DestroyRef,
  Injector,
  computed,
  effect,
  inject,
  runInInjectionContext,
  untracked,
  type Signal,
} from '@angular/core';
import {
  toolRefusal,
  toolResult,
  type FlowToolIssue,
  type FlowToolRefusal,
  type FlowToolResult,
  type JsonValue,
} from '@wireloom/kernel';
import {
  FlowCommands,
  FlowDiagnostics,
  FlowTools,
  FlowTransactions,
  shallowEqual,
  type FlowTool,
  type FlowToolCallOptions,
  type SkippedElement,
} from '@wireloom/primitives';
import { forAgent, issuesForAgent, type AgentCommand } from './agent-command';
import { AGENT_TOOL_OPTIONS } from './agent-tool-options';
import { buildCatalogue, type CatalogueEntry } from './catalogue';
import { endWithFlow, flowEnd, until } from './flow-end';
import { plainResult } from './plain-result';
import { readInput } from './read-input';

/** Set by Angular: `false` in a production build, where everything behind it is left out. */
declare const ngDevMode: unknown;

/** How many things one answer says are wrong. */
const maxIssues = 20;

/** What an edit left alone, when it left everything alone: it has `skipped`, and every other list is empty. */
function nothingDone(result: JsonValue): readonly SkippedElement[] | undefined {
  if (typeof result !== 'object' || result === null || Array.isArray(result)) return undefined;
  const { skipped, ...done } = result as Readonly<Record<string, unknown>>;
  if (!Array.isArray(skipped) || skipped.length === 0) return undefined;
  const isEmpty = Object.values(done).every((value) => Array.isArray(value) && value.length === 0);
  return isEmpty ? (skipped as SkippedElement[]) : undefined;
}

/** The commands an application exposes, and the one way an agent can run them. */
export class DefaultFlowTools extends FlowTools {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly options = inject(AGENT_TOOL_OPTIONS);
  private readonly commands = inject(FlowCommands);
  private readonly transactions = inject(FlowTransactions);
  private readonly diagnostics = inject(FlowDiagnostics);
  private readonly catalogue = computed(() => buildCatalogue(this.commands.list(), this.options));

  override readonly tools: Signal<readonly FlowTool[]> = computed(
    () =>
      Array.from(this.catalogue().entries.values()).flatMap(({ tool, command }) =>
        this.commands.canExecute(command.id)() ? [tool] : [],
      ),
    { equal: shallowEqual },
  );

  constructor() {
    super();
    endWithFlow();
    if (ngDevMode) {
      // Not in the `computed`: a report tells the application. After the render, plugins have added their commands.
      effect(() => {
        const { problems } = this.catalogue();
        untracked(() => {
          for (const [code, message] of problems) this.diagnostics.report(code, message);
        });
      });
    }
  }

  override async call(name: string, input: unknown, { signal }: FlowToolCallOptions = {}): Promise<FlowToolResult> {
    // First, so that a call is never a part of the transaction or the `computed` it is made in.
    await Promise.resolve();
    const entry = this.catalogue().entries.get(name);
    if (!entry) return toolRefusal('unknown-tool', `There is no tool "${name}".`);
    try {
      return await this.run(entry, input, signal ? [signal] : []);
    } catch (error) {
      const details = error instanceof Error ? (error.stack ?? error.message) : String(error);
      this.diagnostics.report('tool-failed', `The tool "${name}" failed. ${details}`);
      return toolRefusal(
        'failed',
        'An error in the application ended the tool. Read the diagram before you try again.',
      );
    }
  }

  /** The five steps of ADR-0017. */
  private async run(entry: CatalogueEntry, input: unknown, callEnds: readonly AbortSignal[]): Promise<FlowToolResult> {
    const { tool, command } = entry;
    const { name } = tool;
    const ends = [flowEnd(this.transactions), ...callEnds];

    const checked = readInput(tool.inputSchema, input);
    const wrong = checked.ok ? this.issuesOf(command, checked.value) : checked.issues;
    if (!checked.ok || wrong.length > 0) {
      const message = 'The input does not match the input schema of the tool. Correct it and call again.';
      return toolRefusal('invalid-input', message, wrong);
    }

    const unavailable = this.unavailable(entry, ends);
    if (unavailable) return unavailable;

    const consequential = command.tool?.consequential;
    if (typeof consequential === 'function' ? consequential(checked.value) : consequential) {
      const refusal = (await this.confirm(entry, checked.value, ends)) ?? this.unavailable(entry, ends);
      if (refusal) return refusal;
    }

    const work = this.transactions.transact(
      () => {
        const running = Promise.resolve(this.execute(command, checked.value));
        // It is awaited below, unless the write itself throws.
        running.catch(() => undefined);
        return running;
      },
      { origin: 'agent', label: name },
    );
    const done = await until(work, ends);
    if (!done) {
      const message = 'The call was ended before its result was known. Read the diagram to see what has changed.';
      return toolRefusal('unavailable', message);
    }

    const result = plainResult(done.value, (issues) => {
      if (!ngDevMode) return;
      const parts = issues.map(({ path, message }) => `"${path}" ${message}`).join('; ');
      this.diagnostics.report(
        'invalid-result',
        `The command "${command.id}" returned something that is not plain data, and an agent gets the rest: ${parts}.`,
      );
    });
    const skipped = nothingDone(result);
    if (!skipped) return toolResult(result);
    const issues = skipped.map(({ id, reason }) => ({ path: '', message: `"${id}": ${reason}` }));
    return toolRefusal('rejected', 'Nothing was changed. The issues say why.', issues);
  }

  /** Why a tool cannot run now, or `undefined` when it can. */
  private unavailable(
    { tool: { name }, command }: CatalogueEntry,
    ends: readonly AbortSignal[],
  ): FlowToolRefusal | undefined {
    if (this.destroyRef.destroyed || ends.some(({ aborted }) => aborted)) {
      return toolRefusal('unavailable', 'The diagram was closed or the call was ended. Nothing was changed.');
    }
    // The command may have gone or been replaced while somebody was asked.
    const isOffered = this.catalogue().entries.get(name)?.command === command;
    if (isOffered && this.commands.canExecute(command.id)()) return undefined;
    return toolRefusal('unavailable', `The tool "${name}" cannot run in the present state of the diagram.`);
  }

  /** Asks the application. Returns the refusal, or `undefined` for a yes. */
  private async confirm(
    { tool: { name, command, title } }: CatalogueEntry,
    input: unknown,
    ends: readonly AbortSignal[],
  ): Promise<FlowToolRefusal | undefined> {
    const { confirm } = this.options;
    if (!confirm) {
      if (ngDevMode) {
        this.diagnostics.report(
          'no-confirmation',
          'An agent ran a command that destroys work, and nobody was asked. Give withAgentTools() a `confirm` function.',
        );
      }
      return undefined;
    }
    const call = { name, command, ...(title !== undefined && { title }), input, signal: AbortSignal.any([...ends]) };
    const asked = runInInjectionContext(this.injector, () => confirm(call));
    const answer = await until(Promise.resolve(asked), ends);
    // When the wait has ended, the question whether the tool is available has the answer.
    return !answer || (answer.value as unknown) === true
      ? undefined
      : toolRefusal('rejected', 'The user or the application did not allow the call. Nothing was changed.');
  }

  private issuesOf(command: AgentCommand, input: unknown): readonly FlowToolIssue[] {
    const find = command[issuesForAgent];
    // Of a flow that is gone nothing can be asked; the next step says that it is.
    if (!find || this.destroyRef.destroyed) return [];
    return runInInjectionContext(this.injector, () => find(input)).slice(0, maxIssues);
  }

  private execute(command: AgentCommand, input: unknown): unknown {
    const run = command[forAgent];
    return run ? runInInjectionContext(this.injector, () => run(input)) : this.commands.execute(command.id, input);
  }
}
