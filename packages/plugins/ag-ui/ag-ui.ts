import type { Signal } from '@angular/core';
import type { FlowToolRefusal } from '@wireloom/kernel';
import type { AgUiContext, AgUiEvent, AgUiTool, AgUiToolMessage } from './ag-ui-event';
import type {
  AgUiAgent,
  AgUiInterrupt,
  AgUiRunError,
  AgUiRunStatus,
  AgUiStep,
  AgUiStepNodes,
  AgUiStepStatus,
} from './run-state';
import type { AgUiState } from './shared-state';

/** The run of the agent, for what the application shows of it. Texts in it are written by the agent. */
export interface AgUiRun {
  /** Where the run is. */
  readonly status: Signal<AgUiRunStatus>;
  /** The steps of the run in the order they started, the finished ones too. */
  readonly steps: Signal<readonly AgUiStep[]>;
  /** The sub-agents of the run. */
  readonly agents: Signal<readonly AgUiAgent[]>;
  /** What the agent waits for, while the status is `interrupted`. */
  readonly interrupts: Signal<readonly AgUiInterrupt[]>;
  /** Why the run failed. The next run clears it. */
  readonly error: Signal<AgUiRunError | undefined>;
  /**
   * The status of the nodes the steps are about. What a node shows of it is up to its template.
   *
   * @param nodeOf - which node a step is about: the node ids by the name of the step, or a function
   * @returns the status by node id. A node with several steps has the most urgent one: `failed`, then `running`,
   *   `interrupted`, `cancelled` and `finished`
   */
  nodes(nodeOf: AgUiStepNodes): Signal<ReadonlyMap<string, AgUiStepStatus>>;
}

/**
 * The flow for an agent that is connected over AG-UI. It takes events and gives back messages; the connection is the
 * business of the application.
 */
export interface AgUi {
  /** The tools of the flow, for `tools` of the run input. The ones that can run now. */
  readonly tools: Signal<readonly AgUiTool[]>;
  /** The selection and the viewport in a sentence each, for `context` of the run input. */
  readonly context: Signal<readonly AgUiContext[]>;
  /** The diagram as agents may see it, for `state` of the run input. */
  readonly state: Signal<AgUiState>;
  /** Why the latest snapshot or delta was not applied, `undefined` when it was. */
  readonly refused: Signal<FlowToolRefusal | undefined>;
  /** The run of the agent. Every caller of `injectAgUi()` in a flow has the same one. */
  readonly run: AgUiRun;
  /**
   * Takes the next event of the stream. Pass on every event, in order, and do not wait for one before the next: the
   * answer to a call takes as long as the user thinks about it. It never rejects.
   *
   * @param event - the event. One that is not for the flow does nothing
   * @returns the answers to the tool calls that were complete with this event, for the next run input. Mostly none
   */
  handle(event: AgUiEvent): Promise<readonly AgUiToolMessage[]>;
  /**
   * Call it when the application gives the run up. Everything that waits for an answer of the user ends, and what still
   * arrives is ignored until the next `RUN_STARTED`. What the agent has changed stays.
   */
  cancel(): void;
}
