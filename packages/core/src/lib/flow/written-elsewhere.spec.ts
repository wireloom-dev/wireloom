// The array of the application reaches the flow in other ways than `[(nodes)]="nodes"`, and it is written by
// others than its handlers. Neither write may be lost in any of them.
import {
  Component,
  Injectable,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  viewChildren,
} from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Node, NodeChangeset } from '@wireloom/kernel';
import { injectFlow, provideFlow, provideWireloom, type FlowTools } from '@wireloom/primitives';
import { injectFlowTools, withAgentTools } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlNodeType } from '../nodes';
import { Wireloom } from './wireloom';

const node = (id: string, x = 0, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y: 0 },
  width: 100,
  height: 40,
  data: {},
  ...more,
});
const ids = (nodes: readonly Node[]): string[] => nodes.map(({ id }) => id);
const add = (id: string) => (nodes: readonly Node[]) => [...nodes, node(id)];

async function start<T>(page: new () => T): Promise<{ page: T; fixture: ComponentFixture<T> }> {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  return { page: fixture.componentInstance, fixture };
}

/** Two views lie between the signal and the flow. */
@Component({
  selector: 'app-inner',
  imports: [Wireloom],
  template: '<wire-loom [(nodes)]="nodes" />',
})
class Inner {
  readonly nodes = model.required<Node[]>();
}
@Component({
  selector: 'app-inner-input',
  imports: [Wireloom],
  template: '<wire-loom [nodes]="nodes()" (nodesChange)="changed()($event)" />',
})
class InnerInput {
  readonly nodes = input.required<Node[]>();
  readonly changed = input.required<(nodes: Node[]) => void>();
}
@Component({ selector: 'app-middle', imports: [Inner], template: '<app-inner [(nodes)]="nodes" />' })
class Middle {
  readonly nodes = model.required<Node[]>();
}

@Injectable({ providedIn: 'root' })
class Store {
  private readonly state = signal({ document: { nodes: [node('a'), node('b', 200)] } });
  readonly nodes = computed(() => this.state().document.nodes);
  readonly save = (nodes: Node[]): void => {
    this.state.set({ document: { nodes } });
  };
}

class Source {
  readonly flow = injectFlow();
  readonly nodes = signal([node('a'), node('b', 200)]);
}
@Component({ imports: [Middle], providers: [provideFlow()], template: '<app-middle [(nodes)]="nodes" />' })
class ThroughModels extends Source {}

@Component({
  imports: [InnerInput],
  providers: [provideFlow()],
  template: '<app-inner-input [nodes]="nodes()" [changed]="save" />',
})
class ThroughInput extends Source {
  readonly save = (nodes: Node[]): void => {
    this.nodes.set(nodes);
  };
}

@Component({ imports: [Wireloom], providers: [provideFlow()], template: '<wire-loom [(nodes)]="nodes" />' })
class Linked {
  readonly flow = injectFlow();
  readonly document = signal([node('a'), node('b', 200)]);
  readonly nodes = linkedSignal(() => this.document());
}

@Component({
  imports: [Wireloom],
  providers: [provideFlow()],
  template: '<wire-loom [nodes]="store.nodes()" (nodesChange)="store.save($event)" />',
})
class Stored {
  readonly flow = injectFlow();
  readonly store = inject(Store);
}

describe('an array that comes from', () => {
  it.each<
    [string, new () => { flow: Source['flow'] }, (page: never) => { nodes: () => Node[]; add(id: string): void }]
  >([
    [
      'two components above, through model()',
      ThroughModels,
      ({ nodes }: ThroughModels) => ({
        nodes,
        add: (id) => {
          nodes.update(add(id));
        },
      }),
    ],
    [
      'a component above, through input()',
      ThroughInput,
      ({ nodes }: ThroughInput) => ({
        nodes,
        add: (id) => {
          nodes.update(add(id));
        },
      }),
    ],
    [
      'a linkedSignal',
      Linked,
      ({ nodes }: Linked) => ({
        nodes,
        add: (id) => {
          nodes.update(add(id));
        },
      }),
    ],
    [
      'a store',
      Stored,
      ({ store }: Stored) => ({
        nodes: store.nodes,
        add: (id) => {
          store.save(add(id)(store.nodes()));
        },
      }),
    ],
  ])('%s', async (_, component, access) => {
    const { page, fixture } = await start(component);
    const app = access(page as never);
    const flow = FlowHarness.find(fixture);
    app.add('one');
    page.flow.addNodes(node('two'));
    app.add('three');
    page.flow.updateNode('three', { className: 'called' });
    expect(ids(app.nodes())).toEqual(['a', 'b', 'one', 'two', 'three']);
    app.add('four');
    await flow.node('b').click();
    await flow.settle();
    expect(ids(app.nodes())).toEqual(['a', 'b', 'one', 'two', 'three', 'four']);
    expect(app.nodes().find(({ id }) => id === 'b')?.selected).toBe(true);
    expect(page.flow.getNodes()).toEqual(app.nodes());
  });

  it('a linkedSignal whose source changes: the new document is there, and what the flow writes into it', async () => {
    const { page, fixture } = await start(Linked);
    page.flow.addNodes(node('of the old one'));
    page.document.set([node('c')]);
    page.flow.addNodes(node('d'));
    await fixture.whenStable();
    expect(ids(page.nodes())).toEqual(['c', 'd']);
    expect(page.flow.getNodes()).toEqual(page.nodes());
  });
});

describe('an application that decides what becomes of a change', () => {
  @Component({
    imports: [Wireloom],
    providers: [provideFlow()],
    template: '<wire-loom [nodes]="nodes()" (nodesChange)="decide($event)" />',
  })
  class Deciding {
    readonly flow = injectFlow();
    readonly nodes = signal([node('a'), node('b', 200)]);
    decision: (nodes: Node[]) => Node[] | undefined = (nodes) => nodes;
    decide(nodes: Node[]): void {
      const decided = this.decision(nodes);
      if (decided) this.nodes.set(decided);
    }
  }

  it('its own write stays when it alters what the flow made of it', async () => {
    const { page, fixture } = await start(Deciding);
    page.decision = (nodes) => nodes.map((entry) => ({ ...entry, position: { ...entry.position, y: 0 } }));
    page.nodes.update(add('new'));
    page.flow.updateNode('b', { position: { x: 300, y: 50 } });
    await fixture.whenStable();
    expect(page.nodes().map(({ id, position }) => [id, position])).toEqual([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 300, y: 0 }],
      ['new', { x: 0, y: 0 }],
    ]);
    expect(page.flow.getNodes()).toEqual(page.nodes());
  });

  it('its own write stays when it rejects the change', async () => {
    const { page, fixture } = await start(Deciding);
    page.decision = () => undefined;
    page.nodes.update(add('new'));
    page.flow.addNodes(node('rejected'));
    await fixture.whenStable();
    expect(ids(page.nodes())).toEqual(['a', 'b', 'new']);
    // Its next write brings the flow back to its array, as without a write before.
    page.nodes.update(add('next'));
    await fixture.whenStable();
    expect(ids(page.flow.getNodes())).toEqual(['a', 'b', 'new', 'next']);
  });

  it('a controlled flow writes nothing by itself', async () => {
    @Component({
      imports: [Wireloom],
      providers: [provideFlow()],
      template: '<wire-loom [nodes]="shown()" controlled (nodeChanges)="hear($event)" />',
    })
    class Controlled {
      readonly flow = injectFlow();
      readonly nodes = signal([node('a'), node('b', 200)]);
      readonly shown = computed(() => this.nodes().filter(({ id }) => id !== 'b'));
      readonly proposed: string[] = [];
      hear(changes: NodeChangeset): void {
        for (const change of changes.toArray()) if (change.type === 'add') this.proposed.push(change.item.id);
      }
    }
    const { page, fixture } = await start(Controlled);
    page.nodes.update(add('new'));
    page.flow.addNodes(node('proposed'));
    await fixture.whenStable();
    expect(page.proposed).toEqual(['proposed']);
    expect(ids(page.nodes())).toEqual(['a', 'b', 'new']);
    expect(ids(page.flow.getNodes())).toEqual(['a', 'new']);
  });
});

describe('several flows', () => {
  @Component({
    selector: 'app-one',
    imports: [Wireloom],
    providers: [provideFlow()],
    template: '<wire-loom [(nodes)]="nodes" />',
  })
  class One {
    readonly flow = injectFlow();
    readonly nodes = model.required<Node[]>();
  }

  it('on one array: a call to each in one handler, and both are there in both', async () => {
    @Component({
      imports: [One],
      template:
        '<app-one #first [(nodes)]="nodes" /><app-one #second [(nodes)]="nodes" /><button (click)="both(first, second)">both</button>',
    })
    class Two {
      readonly nodes = signal([node('a')]);
      flows: One[] = [];
      both(...flows: One[]): void {
        this.flows = flows;
        this.nodes.update(add('app'));
        for (const [index, { flow }] of flows.entries()) flow.addNodes(node(`flow-${String(index)}`));
      }
    }
    const { page, fixture } = await start(Two);
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    await fixture.whenStable();
    const all = ['a', 'app', 'flow-0', 'flow-1'];
    expect(ids(page.nodes())).toEqual(all);
    expect(page.flows.map(({ flow }) => ids(flow.getNodes()))).toEqual([all, all]);
  });

  it('a transaction of one inside a transaction of the other', async () => {
    @Component({ imports: [One], template: '<app-one [(nodes)]="left" /><app-one [(nodes)]="right" />' })
    class Pair {
      readonly left = signal([node('l')]);
      readonly right = signal([node('r')]);
      readonly flows = viewChildren(One);
    }
    const { page, fixture } = await start(Pair);
    const [first, second] = page.flows().map(({ flow }) => flow);
    first?.transact(() => {
      page.right.update(add('app'));
      second?.addNodes(node('flow'));
      page.left.update(add('app'));
      first.addNodes(node('flow'));
      // Nobody sees the draft, also not after the transaction of the other one.
      expect(ids(page.left())).toEqual(['l', 'app']);
    });
    expect([ids(page.left()), ids(page.right())]).toEqual([
      ['l', 'app', 'flow'],
      ['r', 'app', 'flow'],
    ]);
    await fixture.whenStable();
    expect(page.flows().map(({ flow }) => ids(flow.getNodes()))).toEqual([ids(page.left()), ids(page.right())]);
  });

  it('one in a node of the other: a click in the inner one that writes both arrays', async () => {
    @Component({
      imports: [Wireloom, WlNodeType],
      template: `
        <wire-loom id="outer" [(nodes)]="outer">
          <ng-template wlNodeType="flow">
            <wire-loom id="inner" [(nodes)]="inner">
              <ng-template wlNodeType="button"><button type="button" (click)="write()">write</button></ng-template>
            </wire-loom>
          </ng-template>
        </wire-loom>
      `,
    })
    class Nested {
      readonly outer = signal([node('host', 0, { type: 'flow' })]);
      readonly inner = signal([node('guest', 0, { type: 'button' })]);
      write(): void {
        this.outer.update(add('outer'));
        this.inner.update(add('inner'));
      }
    }
    const { page, fixture } = await start(Nested);
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    await fixture.whenStable();
    expect(ids(page.outer())).toEqual(['host', 'outer']);
    expect(ids(page.inner())).toEqual(['guest', 'inner']);
    expect(page.inner()[0]?.selected).toBe(true);
  });
});

describe('an agent', () => {
  @Component({ selector: 'app-agent', template: '' })
  class Agent {
    readonly tools: FlowTools = injectFlowTools();
  }
  @Component({
    imports: [Agent, Wireloom],
    providers: [provideWireloom(withAgentTools({ confirm: () => true }))],
    template: '<wire-loom [(nodes)]="nodes"><app-agent #agent /></wire-loom><button (click)="run(agent)">run</button>',
  })
  class WithAgent {
    readonly nodes = signal([node('a'), node('b', 200)]);
    results: Promise<unknown>[] = [];
    run({ tools }: Agent): void {
      const call = (name: string, value: object): void => {
        this.results.push(tools.call(name, value));
      };
      this.nodes.update(add('one'));
      call('graph_moveNodes', { nodes: [{ id: 'b', x: 300, y: 10 }] });
      this.nodes.update(add('two'));
      call('graph_remove', { nodes: ['a'] });
      this.nodes.update(add('three'));
    }
  }

  it('edits next to the application', async () => {
    const { page, fixture } = await start(WithAgent);
    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
    const results = await Promise.all(page.results);
    await fixture.whenStable();
    expect(results).toEqual([expect.objectContaining({ ok: true }), expect.objectContaining({ ok: true })]);
    expect(ids(page.nodes())).toEqual(['b', 'one', 'two', 'three']);
    expect(page.nodes()[0]?.position).toEqual({ x: 300, y: 10 });
  });
});
