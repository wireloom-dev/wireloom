import type { FlowToolResult, JsonSchema, Rect } from '@wireloom/kernel';
import type { MaybePromise } from './common';
import type { KeySample } from './samples';

/** Arguments of a command, as plain data. */
export type CommandInput = object | undefined;

/**
 * What makes a command a tool an agent can call. The description and the schema are read by a
 * language model: write them for a reader that knows nothing of the application.
 */
export interface ToolMetadata<Input = unknown> {
  /** A short name for people, for a confirmation or a menu. The title of the command by default. */
  readonly title?: string;
  /** What the tool does, when to use it, and where its ids come from. */
  readonly description: string;
  /** The shape of the input. It is checked before the command runs. */
  readonly inputSchema: JsonSchema;
  /** The shape of the result. */
  readonly outputSchema?: JsonSchema;
  /** The command changes nothing. `false` by default. */
  readonly readOnly?: boolean;
  /**
   * The command destroys work or cannot be taken back in one step, so the application is asked
   * first. A function decides by the input. `false` by default.
   */
  readonly consequential?: boolean | ((input: Input) => boolean);
  /** The result has text the application does not control, such as labels a user wrote. `false` by default. */
  readonly untrustedContent?: boolean;
}

/**
 * A named action. Keys, buttons, menus, plugins and agents run the same command.
 *
 * Both functions run in the injection context of the flow. What `execute` writes is grouped by the
 * transactions it opens; run by an agent, it is one transaction with the origin `agent`.
 *
 * @example
 * ```ts
 * const complete: FlowCommand<{ ids: string[] }> = {
 *   id: 'tasks.complete',
 *   execute: ({ ids }) => inject(TaskService).complete(ids),
 * };
 * ```
 */
export interface FlowCommand<Input = unknown, Result = unknown> {
  /** The name, with the prefix of the feature or plugin: `tasks.complete`. */
  readonly id: string;
  /** A short name for people, for a button or a menu. An agent gets it too, unless `tool` has a title of its own. */
  readonly title?: string;
  /**
   * Runs the command.
   *
   * @param input - the arguments
   * @returns plain data, now or later
   */
  execute(input: Input): MaybePromise<Result>;
  /**
   * Whether the command can run now. It is read in a `computed`, so it may read signals and must
   * not write. A command without it can always run.
   */
  canExecute?(): boolean;
  /** Makes the command a tool. Without it an agent never sees the command. */
  readonly tool?: ToolMetadata<Input>;
}

/** Which nodes or edges a command reads. Everything, page by page, without a field. */
export interface ElementsQuery {
  /** The ids to read. */
  ids?: string[];
  /** The type they have. */
  type?: string;
  /** Text they contain. */
  search?: string;
  /** A node they are connected to. */
  connectedTo?: string;
  /** Where the page before ended. */
  cursor?: string;
  /** How many to read. */
  limit?: number;
  /** How many characters the answer has at most. */
  maxLength?: number;
}

/** An element a command left as it was, and why. */
export interface SkippedElement {
  /** The id. */
  id: string;
  /** The reason, written for a model. */
  reason: string;
}

/**
 * The commands of the library with their arguments and results. A plugin adds its own, so that
 * `execute()` checks them.
 *
 * @example
 * ```ts
 * declare module '@wireloom/primitives' {
 *   interface FlowCommandMap {
 *     'tasks.complete': { input: { ids: string[] }; result: undefined };
 *   }
 * }
 * ```
 */
export interface FlowCommandMap {
  /** Zooms in by one step. */
  'viewport.zoomIn': { input: { duration?: number } | undefined; result: boolean };
  /** Zooms out by one step. */
  'viewport.zoomOut': { input: { duration?: number } | undefined; result: boolean };
  /** Zooms to a level, around the centre. */
  'viewport.zoomTo': { input: { zoom: number; duration?: number }; result: boolean };
  /** Moves the viewport by screen pixels. */
  'viewport.panBy': { input: { x: number; y: number }; result: boolean };
  /** Sets the viewport. */
  'viewport.set': { input: { x?: number; y?: number; zoom?: number; duration?: number }; result: boolean };
  /** Reads the viewport, and the rectangle it shows in flow coordinates. */
  'viewport.get': { input: undefined; result: { x: number; y: number; zoom: number; visible: Rect } };
  /** Shows all nodes, or some. */
  'viewport.fitView': {
    input: { nodeIds?: string[]; padding?: number; duration?: number } | undefined;
    result: boolean;
  };
  /** Selects everything that can be selected. */
  'selection.selectAll': { input: undefined; result: undefined };
  /** Deselects everything. */
  'selection.clear': { input: undefined; result: undefined };
  /** Deletes the selection, or cancels when a guard refuses. */
  'selection.delete': { input: undefined; result: { nodes: string[]; edges: string[] } };
  /** Moves the selected nodes, as the arrow keys do. */
  'selection.move': { input: { x: number; y: number }; result: undefined };
  /** Reads the selected ids. */
  'selection.get': { input: undefined; result: { nodes: string[]; edges: string[] } };
  /** Selects exactly the given elements. */
  'selection.set': { input: { nodes?: string[]; edges?: string[] }; result: undefined };
  /** Gives up the connection the user is making. */
  'connection.cancel': { input: undefined; result: undefined };
  /** Allows or forbids dragging, connecting and selecting. */
  'flow.setInteractive': { input: { interactive: boolean }; result: undefined };
  /** Describes the flow in a compact form, page by page. */
  'graph.describe': {
    input: (Omit<ElementsQuery, 'connectedTo'> & { around?: string; rect?: Rect }) | undefined;
    result: string;
  };
  /**
   * Runs JavaScript an agent has written, with `withAgentCode()`. `code` is the body of an async function. `value` is
   * what it returned, and `error` what went wrong.
   */
  'flow.runCode': { input: { code: string }; result: { value?: unknown; error?: string } };
  /** Reads which types of nodes and edges there are, and what their `data` holds. */
  'graph.getTypes': { input: undefined; result: { nodes: object[]; edges: object[] } };
  /** Reads nodes. */
  'graph.getNodes': { input: ElementsQuery | undefined; result: { nodes: object[]; cursor?: string } };
  /** Reads edges. */
  'graph.getEdges': { input: ElementsQuery | undefined; result: { edges: object[]; cursor?: string } };
  /** Finds nodes and edges. */
  'graph.find': { input: ElementsQuery; result: { nodes: object[]; edges: object[]; cursor?: string } };
  /** Adds nodes. */
  'graph.addNodes': { input: { nodes: object[] }; result: { added: string[]; skipped: SkippedElement[] } };
  /** Adds edges, through the guards. */
  'graph.addEdges': { input: { edges: object[] }; result: { added: string[]; skipped: SkippedElement[] } };
  /** Changes nodes. */
  'graph.updateNodes': {
    input: { nodes: { id: string }[] };
    result: { updated: string[]; skipped: SkippedElement[] };
  };
  /** Changes edges. */
  'graph.updateEdges': {
    input: { edges: { id: string }[] };
    result: { updated: string[]; skipped: SkippedElement[] };
  };
  /** Moves nodes. */
  'graph.moveNodes': {
    input: { nodes: { id: string; x: number; y: number }[] };
    result: { moved: string[]; skipped: SkippedElement[] };
  };
  /** Deletes nodes and edges, through the guard. */
  'graph.remove': {
    input: { nodes?: string[]; edges?: string[] };
    result: { nodes: string[]; edges: string[]; skipped: SkippedElement[] };
  };
  /** Adds, changes and deletes in one step. */
  'graph.patch': {
    input: {
      add?: { nodes?: object[]; edges?: object[] };
      update?: { nodes?: { id: string }[]; edges?: { id: string }[] };
      remove?: { nodes?: string[]; edges?: string[] };
    };
    result: { added: string[]; updated: string[]; removed: string[]; skipped: SkippedElement[] };
  };
}

/** The id of a command: a known one, or any other. */
export type FlowCommandId = keyof FlowCommandMap | (string & {});

/** The arguments of a command. */
export type FlowCommandInput<Id> = Id extends keyof FlowCommandMap ? FlowCommandMap[Id]['input'] : unknown;

/** The result of a command. */
export type FlowCommandResult<Id> = Id extends keyof FlowCommandMap ? FlowCommandMap[Id]['result'] : unknown;

/** The parameters of `execute()` after the id: the input may be left out when the command allows `undefined`. */
export type FlowCommandArgs<Id> =
  undefined extends FlowCommandInput<Id> ? [input?: FlowCommandInput<Id>] : [input: FlowCommandInput<Id>];

/**
 * Key bindings: a key chord and the id of the command it runs, or `null` to remove a binding.
 * `Mod` is the command key on macOS and the control key elsewhere.
 *
 * Instead of a command, a chord can be bound to an activation key by its name:
 * `{ s: 'selection', Shift: null }` draws a selection rectangle while `s` is held.
 */
export type KeyBindings = Readonly<Record<string, FlowCommandId | null>>;

/** One binding of the keymap. */
export interface KeyBinding {
  /** The key or chord, as written. */
  readonly keyCode: string | readonly string[];
  /** The command it runs. */
  readonly command: string;
  /** The input the command is run with. */
  readonly input?: unknown;
  /**
   * Makes the input from the key press instead, for a step that depends on a modifier.
   *
   * @param sample - the key press
   */
  readonly inputFor?: (sample: KeySample) => unknown;
  /**
   * Whether the binding holds for a key press, for keys that mean something only on a focused node.
   * It always holds without it. When it does not hold, the next binding of the chord is asked.
   *
   * @param sample - the key press
   */
  readonly when?: (sample: KeySample) => boolean;
  /** Whether a chord with a modifier also runs while the user types in a text field. `true` by default, as upstream. */
  readonly actInsideInputWithModifier?: boolean;
}

/** The keys that change what a pointer does while they are held. */
export type ActivationKey = 'selection' | 'multi-selection' | 'pan' | 'zoom';

/** One tool of the catalogue, as an agent sees it. */
export interface FlowTool {
  /** The name an agent calls: the prefix and the command id, with `_` for each `.`. At most 64 characters. */
  readonly name: string;
  /** The command it runs. */
  readonly command: string;
  /** A short name for people. */
  readonly title?: string;
  /** What the tool does. */
  readonly description: string;
  /** The shape of the input. */
  readonly inputSchema: JsonSchema;
  /** The shape of the result. */
  readonly outputSchema?: JsonSchema;
  /** Whether the tool changes nothing. */
  readonly readOnly: boolean;
  /**
   * Whether every call destroys work or cannot be taken back in one step. `false` when it depends
   * on the input; the application is asked all the same.
   */
  readonly consequential: boolean;
  /** Whether the result has text the application does not control. */
  readonly untrustedContent: boolean;
}

/** Options of a call. */
export interface FlowToolCallOptions {
  /** Ends the wait for a confirmation or a result. A write that has happened stays. */
  readonly signal?: AbortSignal;
}

/** The function that calls a tool. It never throws and never rejects. */
export type CallFlowTool = (name: string, input: unknown, options?: FlowToolCallOptions) => Promise<FlowToolResult>;
