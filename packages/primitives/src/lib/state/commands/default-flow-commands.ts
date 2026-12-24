import { Injector, computed, inject, runInInjectionContext, signal, untracked, type Signal } from '@angular/core';
import { FlowCommands, FlowDiagnostics } from '../../contracts';
import { AGENT_TOOLS, FLOW_COMMANDS } from '../../tokens';
import type {
  FlowCommand,
  FlowCommandArgs,
  FlowCommandId,
  FlowCommandResult,
  MaybePromise,
  Unregister,
} from '../../types';
import { injectRegistered } from '../../utils/extensions';

declare const ngDevMode: unknown;

/** The commands of the providers, then the ones added while the flow runs. */
export class DefaultFlowCommands extends FlowCommands {
  private readonly injector = inject(Injector);
  private readonly diagnostics = inject(FlowDiagnostics);
  private readonly agentTools = inject(AGENT_TOOLS, { optional: true });
  private readonly provided = this.registered();
  private readonly added = signal<readonly { readonly command: FlowCommand }[]>([]);
  /** By id. A command that replaces another one takes its place in the order. */
  private readonly byId = computed(
    () =>
      new Map(
        [...this.provided, ...this.added().map(({ command }) => command)].map((command) => [command.id, command]),
      ),
  );
  private readonly available = new Map<string, Signal<boolean>>();

  override readonly list = computed<readonly FlowCommand[]>(() => [...this.byId().values()]);

  override execute<Id extends FlowCommandId>(
    id: Id,
    ...[input]: FlowCommandArgs<Id>
  ): MaybePromise<FlowCommandResult<Id> | undefined> {
    return untracked(() => {
      const command = this.byId().get(id);
      if (!command) {
        if (ngDevMode) {
          this.diagnostics.report(
            'unknown-command',
            `There is no command "${id}". Register it with provideFlowCommand() or withCommands().`,
          );
        }
        return undefined;
      }
      if (!this.canExecute(id)()) {
        if (ngDevMode) this.diagnostics.log('command', id, 'cannot run now');
        return undefined;
      }
      // The map of the command types says what a command returns; a command is registered without them.
      return runInInjectionContext(this.injector, () => command.execute(input)) as MaybePromise<FlowCommandResult<Id>>;
    });
  }

  override canExecute(id: FlowCommandId): Signal<boolean> {
    let available = this.available.get(id);
    if (!available) {
      available = computed(() => {
        const command = this.byId().get(id);
        return command !== undefined && runInInjectionContext(this.injector, () => command.canExecute?.() !== false);
      });
      this.available.set(id, available);
    }
    return available;
  }

  override register(command: FlowCommand): Unregister {
    // An object of its own, so that a registration only ends itself.
    const entry = { command: this.forAgents(command, false) };
    this.added.update((entries) => [...entries, entry]);
    return () => {
      this.added.update((entries) => entries.filter((other) => other !== entry));
    };
  }

  /** The commands of the library, then the ones of the application. */
  private registered(): readonly FlowCommand[] {
    const { builtIn, added } = injectRegistered(FLOW_COMMANDS);
    return [
      ...builtIn.map((command) => this.forAgents(command, true)),
      ...added.map((command) => this.forAgents(command, false)),
    ];
  }

  /** The command with what agents are told about it. Without agent tools nobody reads that, and it stays as it is. */
  private forAgents(command: FlowCommand, builtIn: boolean): FlowCommand {
    return this.agentTools?.describe(command, builtIn, this.diagnostics) ?? command;
  }
}
