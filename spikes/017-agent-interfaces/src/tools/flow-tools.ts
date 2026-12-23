import { computed, signal } from '@angular/core';
import type { FlowRuntime, FlowTx } from '../flow/store';
import {
  Refusal,
  type FlowCommand,
  type FlowTool,
  type FlowToolErrorCode,
  type FlowToolResult,
  type FlowTools,
} from './contract';
import { validate, type Issue } from './json-schema';

export interface ConfirmRequest {
  readonly tool: FlowTool;
  readonly input: unknown;
}

export interface FlowToolsOptions {
  readonly expose?: readonly string[];
  readonly prefix?: string;
  readonly confirm?: (request: ConfirmRequest) => boolean | Promise<boolean>;
  readonly onError?: (error: unknown) => void;
}

// The type every command is stored as: input types differ, and validation is what makes them true.
export type AnyCommand = FlowCommand<FlowTx, any, unknown>; // eslint-disable-line @typescript-eslint/no-explicit-any

const NAME = /^[A-Za-z0-9_-]{1,64}$/;

export function createFlowTools(
  runtime: FlowRuntime,
  commands: readonly AnyCommand[],
  options: FlowToolsOptions = {},
): FlowTools {
  const registry = new Map<string, { command: AnyCommand; tool: FlowTool }>();
  for (const command of commands) {
    const meta = command.tool;
    if (!meta || (options.expose && !options.expose.includes(command.id))) continue;
    const name = `${options.prefix ?? ''}${command.id.replaceAll('.', '_')}`;
    if (!NAME.test(name) || registry.has(name)) throw new Error(`Invalid or duplicate tool name "${name}"`);
    registry.set(name, {
      command,
      tool: {
        name,
        command: command.id,
        ...(meta.title ? { title: meta.title } : {}),
        description: meta.description,
        inputSchema: meta.inputSchema,
        ...(meta.outputSchema ? { outputSchema: meta.outputSchema } : {}),
        readOnly: meta.readOnly ?? false,
        consequential: meta.consequential === true,
        untrustedContent: meta.untrustedContent ?? false,
      },
    });
  }
  const exposed = signal([...registry.values()].map((entry) => entry.tool));

  const refuse = (code: FlowToolErrorCode, message: string, issues?: readonly Issue[]): FlowToolResult => ({
    ok: false,
    error: { code, message, ...(issues ? { issues } : {}) },
  });

  return {
    tools: computed(exposed),
    async call(name, input, callOptions = {}) {
      const entry = registry.get(name);
      if (!entry) return refuse('unknown-tool', 'No such tool.');
      const { command, tool } = entry;
      const signals = [runtime.destroyed, ...(callOptions.signal ? [callOptions.signal] : [])];
      const abort = AbortSignal.any(signals);
      const gone = () =>
        refuse('unavailable', runtime.destroyed.aborted ? 'The flow no longer exists.' : 'The call was aborted.');
      if (abort.aborted) return gone();

      try {
        const checked = validate(tool.inputSchema, input ?? {});
        if (!checked.ok) return refuse('invalid-input', 'The input does not match the schema.', checked.issues);
        const value = checked.value;
        const available = () => command.canExecute?.({ read: runtime.peek() }, value) ?? true;

        let reason = available();
        if (reason !== true) return refuse('unavailable', reason);

        const consequential = command.tool?.consequential;
        const ask = typeof consequential === 'function' ? consequential(value) : consequential === true;
        if (ask && options.confirm) {
          const confirmed = await untilAborted(Promise.resolve(options.confirm({ tool, input: value })), abort);
          if (abort.aborted) return gone();
          if (!confirmed) return refuse('rejected', 'The user did not confirm the action.');
          // The flow may have changed while the user was deciding.
          reason = available();
          if (reason !== true) return refuse('unavailable', reason);
        }

        const result = runtime.transaction({ origin: 'agent', label: tool.name }, (tx) => command.execute(tx, value));
        return { ok: true, result };
      } catch (error) {
        if (error instanceof Refusal) return refuse(error.code, error.message, error.issues);
        options.onError?.(error);
        return refuse('failed', 'The command failed.');
      }
    },
  };
}

function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return resolve(undefined);
    const stop = () => resolve(undefined);
    signal.addEventListener('abort', stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}
