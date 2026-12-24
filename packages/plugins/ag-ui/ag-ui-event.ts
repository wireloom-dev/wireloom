/*
 * The part of the AG-UI protocol the bridge uses, as types of our own: the plugin depends on no AG-UI package, and the
 * events, tools and messages of `@ag-ui/core` fit these types.
 */

/**
 * An event of an AG-UI stream. The fields are the ones the bridge reads; it checks them itself, because the agent wrote
 * them. An event of another type is ignored.
 */
export interface AgUiEvent {
  /** What happened, for example `TOOL_CALL_START`. */
  readonly type: string;
  /** The run, of `RUN_STARTED` and `RUN_FINISHED`. */
  readonly runId?: unknown;
  /** The conversation of the run. Not used. */
  readonly threadId?: unknown;
  /** What the run was started with. With it a run after an interrupt says whether it resumes. */
  readonly input?: unknown;
  /** How the run or the sub-agent ended. */
  readonly outcome?: unknown;
  /** What went wrong, for people. */
  readonly message?: unknown;
  /** What went wrong, for programs. */
  readonly code?: unknown;
  /** The step, of `STEP_STARTED` and `STEP_FINISHED`. */
  readonly stepName?: unknown;
  /** The sub-agent the event is from or about. */
  readonly subagentRunId?: unknown;
  /** The name of the sub-agent that starts. */
  readonly name?: unknown;
  /** The tool call the event is about. */
  readonly toolCallId?: unknown;
  /** The tool that is called. */
  readonly toolCallName?: unknown;
  /** A part of the arguments, or a JSON Patch for the shared state. */
  readonly delta?: unknown;
  /** The new shared state. */
  readonly snapshot?: unknown;
}

/** A tool of the flow, for `tools` of the run input. */
export interface AgUiTool {
  /** The name the agent calls. */
  readonly name: string;
  /** What the tool does. */
  readonly description: string;
  /** The shape of the arguments, as a JSON Schema. */
  readonly parameters: object;
}

/** A sentence about the flow, for `context` of the run input. */
export interface AgUiContext {
  /** What the sentence is about. */
  readonly description: string;
  /** The sentence. */
  readonly value: string;
}

/** The answer to a tool call, for `messages` of the next run input. */
export interface AgUiToolMessage {
  /** The id of the message, made of the id of the call. */
  readonly id: string;
  /** Who speaks. */
  readonly role: 'tool';
  /** The call it answers. */
  readonly toolCallId: string;
  /** The result or the refusal, as JSON. */
  readonly content: string;
  /** What went wrong, when the call was refused. */
  readonly error?: string;
}

/** The text of a field, `undefined` when it is missing or no text. */
export function textOf(source: unknown, name: string): string | undefined {
  if (typeof source !== 'object' || source === null || !Object.hasOwn(source, name)) return undefined;
  const value: unknown = Reflect.get(source, name);
  return typeof value === 'string' ? value : undefined;
}

/** A field of its own, `undefined` when it is missing. */
export const fieldOf = (source: unknown, name: string): unknown =>
  typeof source === 'object' && source !== null && Object.hasOwn(source, name) ? Reflect.get(source, name) : undefined;
