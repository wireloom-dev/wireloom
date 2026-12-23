// The shapes proposed for WP-001 to freeze (docs/adr/proposed/WP-017-agent-tools.md).
import type { Signal } from '@angular/core';
import type { Issue, JsonSchema } from './json-schema';

/** Makes a command a tool. A command without it is never offered to an agent. */
export interface ToolMetadata<I = never> {
  readonly title?: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly outputSchema?: JsonSchema;
  readonly readOnly?: boolean;
  /** A function when only some inputs destroy work; the protocol hint is then `false`, confirmation still runs. */
  readonly consequential?: boolean | ((input: I) => boolean);
  readonly untrustedContent?: boolean;
}

export interface CommandContext<Tx> {
  readonly read: Tx;
}

export interface FlowCommand<Tx, I = never, R = unknown> {
  /** Dotted id, `graph.addNodes`. The tool name is derived from it. */
  readonly id: string;
  /** `true`, or the reason it cannot run now. */
  canExecute?(context: CommandContext<Tx>, input: I): true | string;
  /** Runs inside one transaction; throws `Refusal` to leave the flow unchanged. */
  execute(tx: Tx, input: I): R;
  readonly tool?: ToolMetadata<I>;
}

export interface FlowTool {
  /** `prefix` + command id with `.` written `_`: valid for WebMCP and for model APIs alike. */
  readonly name: string;
  readonly command: string;
  readonly title?: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly outputSchema?: JsonSchema;
  readonly readOnly: boolean;
  readonly consequential: boolean;
  readonly untrustedContent: boolean;
}

export type FlowToolErrorCode = 'invalid-input' | 'unknown-tool' | 'unavailable' | 'rejected' | 'failed';

export type FlowToolResult =
  | { readonly ok: true; readonly result: unknown }
  | {
      readonly ok: false;
      readonly error: {
        readonly code: FlowToolErrorCode;
        readonly message: string;
        readonly issues?: readonly Issue[];
      };
    };

export interface FlowToolCallOptions {
  /** Aborting before the transaction starts answers `unavailable` and changes nothing. */
  readonly signal?: AbortSignal;
}

export interface FlowTools {
  readonly tools: Signal<readonly FlowTool[]>;
  call(name: string, input: unknown, options?: FlowToolCallOptions): Promise<FlowToolResult>;
}

/** Thrown by a command to refuse; never reaches an agent as a throw. */
export class Refusal extends Error {
  constructor(
    message: string,
    readonly issues?: readonly Issue[],
    readonly code: FlowToolErrorCode = 'rejected',
  ) {
    super(message);
  }
}
