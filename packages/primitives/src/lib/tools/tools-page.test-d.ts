import { Component, ViewEncapsulation, signal, viewChild, type Provider } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  ConnectionMode,
  type CommittedTransaction,
  type CoordinateExtent,
  type Edge,
  type EdgeChangeset,
  type FlowToolResult,
  type IsValidConnection,
  type Node,
  type NodeChangeset,
} from '@wireloom/kernel';
import {
  FlowEvents,
  WlFlow,
  provideWireloom,
  type BeforeConnect,
  type FlowErrorEvent,
  type FlowTools,
  type OnBeforeDelete,
} from '@wireloom/primitives';
import { withAgentTools, type AgentToolOptions } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Arrays, Canvas, row } from '../api/flow-page.test-d';
import { UndoRedo } from '../api/undo-redo.test-d';

/*
 * What the specs of this directory share: an editor an agent and a person work with, and the calls of the agent.
 * The specs are here, and not next to the agent tools, to use the proof of undo and redo.
 */

/** What an application may say about its flow. */
export interface Rules {
  readonly nodesDraggable?: boolean;
  readonly nodesConnectable?: boolean;
  readonly elementsSelectable?: boolean;
  readonly snapToGrid?: boolean;
  readonly nodeExtent?: CoordinateExtent;
  readonly connectionMode?: ConnectionMode;
  readonly isValidConnection?: IsValidConnection;
  readonly beforeConnect?: BeforeConnect;
  readonly beforeDelete?: OnBeforeDelete;
}

@Component({
  encapsulation: ViewEncapsulation.None,
  imports: [Arrays, Canvas, UndoRedo, WlFlow],
  template: `
    <div
      wlFlow
      appUndoRedo
      appArrays
      [controlled]="controlled()"
      [nodesDraggable]="rules().nodesDraggable"
      [nodesConnectable]="rules().nodesConnectable"
      [elementsSelectable]="rules().elementsSelectable"
      [snapToGrid]="rules().snapToGrid"
      [snapGrid]="[50, 50]"
      [nodeExtent]="rules().nodeExtent"
      [connectionMode]="rules().connectionMode"
      [isValidConnection]="rules().isValidConnection"
      [beforeConnect]="rules().beforeConnect"
      [beforeDelete]="rules().beforeDelete"
      [(nodes)]="nodes"
      [(edges)]="edges"
      (nodeChanges)="nodeChanges.push($event)"
      (edgeChanges)="edgeChanges.push($event)"
      (nodesDelete)="told.push(['nodesDelete', $event.length])"
      (edgesDelete)="told.push(['edgesDelete', $event.length])"
      (flowError)="errors.push($event)"
    >
      @if (canvas()) {
        <app-canvas />
      }
    </div>
  `,
})
export class Editor {
  readonly canvas = signal(true);
  readonly controlled = signal(false);
  readonly rules = signal<Rules>({});
  readonly nodes = signal<Node[] | undefined>(row().nodes);
  readonly edges = signal<Edge[] | undefined>(row().edges);
  readonly history = viewChild.required(UndoRedo);
  readonly nodeChanges: NodeChangeset[] = [];
  readonly edgeChanges: EdgeChangeset[] = [];
  readonly told: (readonly [string, number])[] = [];
  readonly errors: FlowErrorEvent[] = [];
}

/** What a test starts from. */
export interface Start extends AgentToolOptions {
  readonly nodes?: Node[];
  readonly edges?: Edge[];
  readonly rules?: Rules;
  readonly controlled?: boolean;
  /** Without it no node and no handle is on the screen. */
  readonly canvas?: boolean;
  readonly providers?: Provider[];
}

export interface Session {
  readonly fixture: ComponentFixture<Editor>;
  readonly editor: Editor;
  readonly flow: FlowHarness;
  readonly tools: FlowTools;
  /** What the flow has committed since the start, without the sizes the page finds out. */
  readonly committed: CommittedTransaction[];
  /** The nodes and edges without the sizes the page finds out, to compare. */
  readonly graph: () => unknown;
  /** Calls a tool, checks that the answer is plain data, and shows what it did. */
  readonly call: (name: string, input?: unknown) => Promise<FlowToolResult>;
  /** Calls a tool that has to work, and returns its result. */
  readonly result: (name: string, input?: unknown) => Promise<unknown>;
  readonly names: () => string[];
}

/** An editor with the nodes `a`, `b` and `c` in a row and an edge from `a` to `b`, unless a test wants another. */
export async function openEditor(start: Start = {}): Promise<Session> {
  const { nodes, edges, rules, controlled = false, canvas = true, providers = [], ...options } = start;
  TestBed.configureTestingModule({
    providers: [provideWireloomTesting(), provideWireloom(withAgentTools(options)), ...providers],
  });
  const fixture = TestBed.createComponent(Editor);
  const editor = fixture.componentInstance;
  editor.canvas.set(canvas);
  if (nodes) editor.nodes.set(nodes);
  if (edges) editor.edges.set(edges);
  if (rules) editor.rules.set(rules);
  const flow = FlowHarness.find(fixture);
  const { tools, events } = flow.runtime;
  await flow.settle();
  editor.controlled.set(controlled);
  await flow.settle();
  for (const list of [editor.nodeChanges, editor.edgeChanges]) list.length = 0;

  const committed: CommittedTransaction[] = [];
  (events satisfies FlowEvents).on('transaction', (transaction) => {
    if (transaction.meta.label !== 'measure') committed.push(transaction);
  });
  const call = async (name: string, input?: unknown): Promise<FlowToolResult> => {
    const answer = await tools.call(name, input);
    expect(structuredClone(answer)).toEqual(answer);
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    await flow.settle();
    return answer;
  };
  return {
    fixture,
    editor,
    flow,
    tools,
    committed,
    graph: () =>
      structuredClone({
        nodes: editor.nodes()?.map((node) => ({ ...node, measured: undefined })),
        edges: editor.edges(),
      }),
    call,
    result: async (name, input) => {
      const answer = await call(name, input);
      if (!answer.ok) throw new Error(JSON.stringify(answer.error));
      return answer.result;
    },
    names: () => tools.tools().map(({ name }) => name),
  };
}
