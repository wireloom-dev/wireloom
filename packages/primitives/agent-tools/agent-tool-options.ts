import { InjectionToken } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import type { MaybePromise } from '@wireloom/primitives';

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
  /** Put before the name of each tool, to tell the flows of a page apart. */
  readonly prefix?: string;
}

/** What agents may do, from `withAgentTools()`. The nearest one wins. */
export const AGENT_TOOL_OPTIONS: InjectionToken<AgentToolOptions> = new InjectionToken<AgentToolOptions>(
  'wireloom agent tool options',
);
