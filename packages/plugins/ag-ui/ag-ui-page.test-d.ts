import { Component, Directive, ViewEncapsulation, signal, viewChild, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Handle,
  Wireloom,
  provideWireloom,
  ConnectionMode,
  type BeforeConnect,
  type CommittedTransaction,
  type Edge,
  type Node,
  type OnBeforeDelete,
} from '@wireloom/core';
import { withAgentTools, type AgentToolOptions, type FlowToolCall } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { injectAgUi, type AgUiEvent, type AgUiToolMessage } from './public-api';

/*
 * The pages of the specs of this directory. With this name the file is type checked, linted and not shipped.
 */

/** A node with two ways out and two ways in, of which one is closed. It takes no connection to `b`. */
@Component({
  imports: [Handle],
  template: `
    <wl-handle type="source" position="right" id="out" [isValidConnection]="check" />
    <wl-handle type="source" position="right" id="closed" [connectable]="false" />
    <wl-handle type="target" position="left" id="in" />
  `,
  encapsulation: ViewEncapsulation.None,
})
class PortsNode {
  protected readonly check = ({ target }: { target: string }): boolean => target !== 'b';
}

/** `a` joined to `b`, and `child` inside `group`. */
@Directive()
export abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } },
    { id: 'b', position: { x: 300, y: 0 }, data: { label: 'B' } },
    { id: 'group', position: { x: 0, y: 200 }, width: 300, height: 200, data: {} },
    { id: 'child', parentId: 'group', position: { x: 20, y: 60 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly draggable = signal(true);
  readonly controlled = signal(false);
  readonly connectionMode = signal<ConnectionMode>(ConnectionMode.Strict);
  readonly beforeDelete = signal<OnBeforeDelete | undefined>(undefined);
  readonly beforeConnect = signal<BeforeConnect | undefined>(undefined);
  readonly isShown = signal(true);
  readonly transactions: CommittedTransaction[] = [];
  readonly deleted: string[] = [];
}

@Component({ selector: 'app-agent', template: '', encapsulation: ViewEncapsulation.None })
export class Agent {
  readonly agUi = injectAgUi();
}

@Component({
  imports: [Agent, FlowProvider, Wireloom],
  template: `<wl-flow-provider>
    @if (isShown()) {
      <app-agent />
    }
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [controlled]="controlled()"
      [nodeTypes]="nodeTypes"
      [connectionMode]="connectionMode()"
      [nodesDraggable]="draggable()"
      [beforeDelete]="beforeDelete()"
      [beforeConnect]="beforeConnect()"
      (delete)="deleted.push(ids($event))"
    />
  </wl-flow-provider>`,
  encapsulation: ViewEncapsulation.None,
})
export class OnFlow extends Page {
  protected readonly nodeTypes = { ports: PortsNode };
  readonly agent = viewChild(Agent);

  protected ids({ nodes, edges }: { nodes: readonly Node[]; edges: readonly Edge[] }): string {
    return [...nodes, ...edges].map(({ id }) => id).join(' ');
  }
}

/** An answer the test gives when it wants to. */
export class Asked {
  readonly calls: FlowToolCall[] = [];
  private readonly waiting: ((answer: boolean) => void)[] = [];

  readonly confirm = (call: FlowToolCall): Promise<boolean> => {
    this.calls.push(call);
    return new Promise((resolve) => this.waiting.push(resolve));
  };

  /** Answers the oldest question. */
  answer(answer: boolean): void {
    this.waiting.shift()?.(answer);
  }
}

export type AnswerOf = Readonly<{
  ok: boolean;
  result?: unknown;
  error?: { code: string; message: string; issues?: unknown };
}>;

/** What a message says. */
export const answerOf = ({ content }: AgUiToolMessage): AnswerOf => JSON.parse(content) as AnswerOf;

/** The three events of a call. */
export const callOf = (toolCallId: string, toolCallName: string, input: unknown): AgUiEvent[] => {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  const half = Math.ceil(text.length / 2);
  return [
    { type: 'TOOL_CALL_START', toolCallId, toolCallName },
    { type: 'TOOL_CALL_ARGS', toolCallId, delta: text.slice(0, half) },
    { type: 'TOOL_CALL_ARGS', toolCallId, delta: text.slice(half) },
    { type: 'TOOL_CALL_END', toolCallId },
  ];
};

/** Lets everything run that waits for nothing but a promise. */
export const idle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Opens a page with agent tools; `false` opens it without. */
export async function open<P extends OnFlow>(options: AgentToolOptions | false = {}, page?: Type<P>) {
  TestBed.configureTestingModule({
    providers: [provideWireloomTesting(), ...(options ? [provideWireloom(withAgentTools(options))] : [])],
  });
  const fixture = TestBed.createComponent<OnFlow>(page ?? OnFlow);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const { componentInstance } = fixture;
  const agUi = componentInstance.agent()?.agUi;
  if (!agUi) throw new Error('There is no agent on the page.');
  flow.runtime.events.on('transaction', (transaction) => {
    // The sizes of new nodes are measured and written by the flow itself.
    if (transaction.meta.label !== 'measure') componentInstance.transactions.push(transaction);
  });
  /** Sends events one after the other, without waiting, and gives all answers. */
  const send = async (...events: AgUiEvent[]) => {
    const answers = (await Promise.all(events.map((event) => agUi.handle(event)))).flat();
    await flow.settle();
    return answers;
  };
  return {
    page: componentInstance,
    flow,
    agUi,
    send,
    snapshot: (snapshot: unknown) => send({ type: 'STATE_SNAPSHOT', snapshot }),
    delta: (...delta: readonly object[]) => send({ type: 'STATE_DELTA', delta }),
    call: async (name: string, input: unknown, id = 'c') => {
      const [message] = await send(...callOf(id, name, input));
      if (!message) throw new Error('The call has no answer.');
      return message;
    },
    node: (id: string) => componentInstance.nodes().find((node) => node.id === id),
    edge: (id: string) => componentInstance.edges().find((edge) => edge.id === id),
    /** The code and the paths of the latest refusal. */
    refusal: () => {
      const refused = agUi.refused();
      return refused && [refused.error.code, ...(refused.error.issues ?? []).map(({ path }) => path)];
    },
  };
}
