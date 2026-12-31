import { InjectionToken } from '@angular/core';
import type { AgentAccess, Edge, IsValidConnection, JsonSchema, Node } from '@wireloom/kernel';
import type { BeforeConnect, BeforeReconnect, MaybePromise, OnBeforeDelete } from '@wireloom/primitives';

/** What of a node and an edge an agent may see. */
export interface AgentProjection {
  /**
   * The fields of a node to show.
   *
   * @param node - the whole node
   */
  readonly node?: (node: Node) => object;
  /**
   * The fields of an edge to show.
   *
   * @param edge - the whole edge
   */
  readonly edge?: (edge: Edge) => object;
}

/** What an agent is told about a type of node or edge. */
export interface AgentType {
  /** What it is for and how it looks, for a model. */
  readonly description?: string;
  /** What its `data` holds. What an agent sends for this type is checked against it. */
  readonly data?: JsonSchema;
}

/** What an agent is told about the types, by their names. */
export interface AgentTypes {
  /** The types of nodes. */
  readonly nodes?: Readonly<Record<string, AgentType>>;
  /** The types of edges. */
  readonly edges?: Readonly<Record<string, AgentType>>;
}

/** A function of the application that an agent may choose by its name. */
export interface AgentFunction<Run> {
  /** What it does, for a model. */
  readonly description: string;
  /** The function. */
  readonly run: Run;
}

type Named<Run> = Readonly<Record<string, AgentFunction<Run>>>;

/** The functions an agent may choose from with `flow.setSettings`, by the setting they are for and by their names. */
export interface AgentFunctions {
  /** Whether a connection may be made. */
  readonly isValidConnection?: Named<IsValidConnection>;
  /** Asked before a new edge is added. */
  readonly beforeConnect?: Named<BeforeConnect>;
  /** Asked before an edge is moved to another handle. */
  readonly beforeReconnect?: Named<BeforeReconnect>;
  /** Asked before something is deleted. */
  readonly beforeDelete?: Named<OnBeforeDelete>;
  /** The colour of each node in the minimap. */
  readonly nodeColor?: Named<(node: Node) => string>;
  /** The colour of the border of each node in the minimap. */
  readonly nodeStrokeColor?: Named<(node: Node) => string>;
  /** The CSS class of each node in the minimap. */
  readonly nodeClass?: Named<(node: Node) => string>;
}

/** A call an agent wants to make, as `confirm` sees it. */
export interface FlowToolCall {
  /** The name of the tool. */
  readonly name: string;
  /** The command it runs. */
  readonly command: string;
  /** A short name for people. */
  readonly title?: string;
  /** The input, already checked against the schema. */
  readonly input: unknown;
  /** Aborts when nobody waits for the answer any more: the agent ended the call, or the flow has gone. */
  readonly signal: AbortSignal;
}

/** Options of `withAgentTools()`. */
export interface AgentToolOptions {
  /** The ids of the commands an agent may call. Every command that describes itself, by default. */
  readonly expose?: readonly string[];
  /** What an agent sees of the elements. The public fields and `data`, by default. */
  readonly project?: AgentProjection;
  /**
   * Asked before a consequential command runs; without a yes the call ends with `rejected`.
   * Without this function the command runs, and development mode says once that nobody is asked.
   * It runs in the injection context of the flow.
   */
  readonly confirm?: (call: FlowToolCall) => MaybePromise<boolean>;
  /**
   * What your types are for and what their `data` holds, such as an icon or a status. An agent reads it with
   * `graph.getTypes`. It finds the names of your types without it.
   */
  readonly types?: AgentTypes;
  /**
   * How much an agent may change. `full` lets it write what a developer can write: any CSS with addresses, class names,
   * HTML attributes, what a person may do with an element, and with `withAgentSettings()` every setting. It still cannot
   * send code, which only `withAgentCode()` allows, and `confirm`, `expose` and your guards still count.
   *
   * Use it only when you trust everything the agent reads. A text by somebody else can make an agent load an image from
   * an address that carries what is in the diagram.
   *
   * @default 'safe'
   */
  readonly access?: AgentAccess;
  /** Functions an agent may choose by name with `withAgentSettings()`, such as a rule for connections. */
  readonly functions?: AgentFunctions;
  /** Put before the name of each tool, to tell the flows of a page apart. */
  readonly prefix?: string;
}

/** A function an agent has written, for a setting that is one. */
export interface AgentCode {
  /** The function as an expression, such as `({ target }) => target === 'b'`. */
  readonly code: string;
}

/**
 * Makes a function of code an agent has written.
 *
 * @param body - the body of the function
 * @param names - the names of its parameters
 */
export type CompileAgentCode = (body: string, names: readonly string[]) => (...values: unknown[]) => unknown;

/** Makes functions of what an agent writes. Nobody provides it but `withAgentCode()`. */
export const AGENT_CODE: InjectionToken<CompileAgentCode> = new InjectionToken<CompileAgentCode>('wireloom agent code');

/** What agents may do, from `withAgentTools()`. The nearest one wins. */
export const AGENT_TOOL_OPTIONS: InjectionToken<AgentToolOptions> = new InjectionToken<AgentToolOptions>(
  'wireloom agent tool options',
);
