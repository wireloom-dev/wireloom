import {
  Component,
  DestroyRef,
  ElementRef,
  HostAttributeToken,
  Injector,
  PLATFORM_ID,
  inject,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ConnectionState,
  EdgesState,
  FlowDiagnostics,
  FlowEvents,
  FlowMeasurer,
  FlowOptions,
  FlowTransactions,
  Keymap,
  NodesState,
  SelectionState,
  ViewportState,
} from '../contracts';
import { provideFlowBehavior, provideWireloom, withDefaults } from '../config';
import { WlFlow } from '../flow';
import { injectFlowEvent } from '../state/events';
import {
  FakeEdgesState,
  FakeNodesState,
  chainEdges,
  gridNodes,
  provideFake,
  render,
  renderOnServer,
} from '../testing-internal';
import { EDGE_CONTEXT, ENTITY_ORIGIN, FLOW_ID, FLOW_INSTANCE, FLOW_OVERRIDES, NODE_CONTEXT, NODE_ID } from '../tokens';
import { FlowProvider } from './flow-provider';
import { injectFlowRuntime, type FlowRuntime } from './flow-runtime';
import { FlowScope } from './flow-scope';

const seen = new Map<string, Probe>();

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    seen.set(inject(new HostAttributeToken('name')), this);
  }
  readonly nodes = inject(NodesState, { optional: true });
  readonly scope = inject(FlowScope, { optional: true });
  readonly id = inject(FLOW_ID, { optional: true });
  readonly runtime: FlowRuntime | null = this.scope && injectFlowRuntime();
}

const probe = (name: string): Probe => {
  const found = seen.get(name);
  if (!found) throw new Error(`No probe "${name}".`);
  return found;
};

@Component({
  imports: [FlowProvider, Probe, WlFlow],
  template: `
    <app-probe name="outside" />
    <wl-flow-provider>
      <app-probe name="beside" />
      <div wlFlow id="first"><app-probe name="first" /></div>
      <div wlFlow><app-probe name="second" /></div>
    </wl-flow-provider>
    <div wlFlow><app-probe name="alone" /></div>
  `,
})
class Page {}

describe('provideFlowScope', () => {
  beforeEach(() => {
    seen.clear();
  });

  it('shares the scope of a provider with the first flow inside, and with nobody else', async () => {
    await TestBed.createComponent(Page).whenStable();
    expect(probe('outside').scope).toBeNull();
    expect(probe('first').nodes).toBe(probe('beside').nodes);
    expect(probe('second').nodes).not.toBe(probe('beside').nodes);
    expect(probe('alone').nodes).not.toBe(probe('second').nodes);
    expect(probe('beside').id?.()).toBe('first');
    expect(probe('alone').id?.()).not.toBe(probe('second').id?.());
  });

  it('gives the provider back when its flow ends', async () => {
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const scope = probe('beside').scope;
    expect(scope?.claim(new ElementRef(null))).toBe(false);
    fixture.destroy();
  });

  it('answers with the same service through the runtime, the class and the token', async () => {
    await TestBed.createComponent(Page).whenStable();
    const { runtime, nodes } = probe('alone');
    expect(runtime?.nodes).toBe(nodes);
    expect(Object.keys(runtime ?? {})).toHaveLength(26);
  });

  it('starts behaviours in the injection context of the flow, outer levels first', async () => {
    const calls: string[] = [];
    const behaviour = (name: string) => () => {
      calls.push(`${name} ${inject(FLOW_ID)() ? 'in' : 'out'}`);
    };
    TestBed.configureTestingModule({
      providers: [provideFlowBehavior(behaviour('application'))],
    });
    @Component({
      imports: [WlFlow],
      template: '<div wlFlow></div>',
      providers: [provideFlowBehavior(behaviour('page')), provideWireloom(withDefaults({ minZoom: 0.1 }))],
    })
    class Level {}
    const fixture = TestBed.createComponent(Level);
    await fixture.whenStable();
    expect(calls).toEqual(['application in', 'page in']);
    const options = fixture.debugElement.children[0]?.injector.get(FlowOptions);
    expect(options?.get('minZoom')()).toBe(0.1);
  });
});

const fakes = {
  provide: FLOW_OVERRIDES,
  useValue: [
    { provide: NodesState, useClass: FakeNodesState },
    { provide: EdgesState, useClass: FakeEdgesState },
  ],
};

/** What stands for a custom node: it says which node its content is in. */
@Component({
  selector: 'app-node',
  template: '<ng-content />',
  providers: [
    { provide: NODE_ID, useValue: signal('outer node') },
    { provide: NODE_CONTEXT, useValue: 'of the outer node' },
    { provide: EDGE_CONTEXT, useValue: 'of an outer edge' },
    { provide: ENTITY_ORIGIN, useValue: 'array' },
  ],
})
class OuterNode {}

@Component({ selector: 'app-inside', template: '' })
class Inside {
  static last: Inside | undefined;
  constructor() {
    Inside.last = this;
  }
  readonly node = [inject(NODE_ID), inject(NODE_CONTEXT), inject(EDGE_CONTEXT), inject(ENTITY_ORIGIN)];
  readonly id = inject(FLOW_ID);
}

describe('the scope of a flow', () => {
  beforeEach(() => {
    seen.clear();
    Inside.last = undefined;
  });

  it('shares no state with another flow on the page', async () => {
    @Component({
      imports: [Probe, WlFlow],
      template: `
        <div wlFlow><app-probe name="left" /></div>
        <div wlFlow><app-probe name="right" /></div>
      `,
    })
    class TwoFlows {}
    await render(TwoFlows, [fakes]);
    const [left, right] = [probe('left').scope?.injector, probe('right').scope?.injector];
    for (const contract of [
      NodesState,
      EdgesState,
      ViewportState,
      SelectionState,
      ConnectionState,
      Keymap,
      FlowOptions,
    ]) {
      expect(left?.get<unknown>(contract)).not.toBe(right?.get<unknown>(contract));
    }
    left?.get(NodesState).setNodes(gridNodes(2));
    expect(right?.get(NodesState).ids()).toEqual([]);
  });

  it('is one of its own inside a node of another flow, with nothing of that node', async () => {
    @Component({
      imports: [Inside, OuterNode, Probe, WlFlow],
      template: `
        <div wlFlow id="outer">
          <app-probe name="outer" />
          <app-node>
            <div wlFlow id="inner"><app-probe name="inner" /><app-inside /></div>
          </app-node>
        </div>
      `,
    })
    class Nested {}
    await render(Nested);
    expect(probe('inner').scope).not.toBe(probe('outer').scope);
    expect(probe('inner').nodes).not.toBe(probe('outer').nodes);
    expect(Inside.last?.id()).toBe('inner');
    expect(Inside.last?.node).toEqual([null, null, null, 'directive']);
  });

  it('gives a component beside the flow the same instance as one inside', async () => {
    const instances: unknown[] = [];
    @Component({ selector: 'app-reader', template: '' })
    class Reader {
      constructor() {
        instances.push(inject(FLOW_INSTANCE));
      }
    }
    @Component({
      imports: [FlowProvider, Reader, WlFlow],
      template: '<wl-flow-provider><app-reader /><div wlFlow><app-reader /></div></wl-flow-provider>',
    })
    class Beside {}
    await render(Beside, [{ provide: FLOW_OVERRIDES, useValue: [{ provide: FLOW_INSTANCE, useFactory: () => ({}) }] }]);
    expect(instances).toHaveLength(2);
    expect(instances[0]).toBe(instances[1]);
  });

  it('is taken by the next flow under a provider, without anything of the one before', async () => {
    const heard: string[] = [];
    const ended: string[] = [];
    @Component({ selector: 'app-child', template: '' })
    class Child {
      constructor() {
        injectFlowEvent('nodesInitialized', () => heard.push('child'));
      }
    }
    @Component({
      imports: [Child, FlowProvider, Probe, WlFlow],
      template: `
        <wl-flow-provider>
          <app-probe name="beside" />
          @if (first()) {
            <div wlFlow id="first" [maxZoom]="7"><app-child /></div>
          } @else if (second()) {
            <div wlFlow><app-probe name="second" /></div>
          }
        </wl-flow-provider>
      `,
      providers: [
        provideFlowBehavior(() => {
          inject(DestroyRef).onDestroy(() => ended.push('a behaviour'));
        }),
      ],
    })
    class OneAfterTheOther {
      readonly first = signal(true);
      readonly second = signal(false);
    }
    const { component, fixture } = await render(OneAfterTheOther);
    const services = probe('beside').scope?.injector;
    const options = services?.get(FlowOptions);
    options?.setInteractivity({ nodesDraggable: false });
    expect(options?.get('maxZoom')()).toBe(7);
    component.first.set(false);
    await fixture.whenStable();
    expect(ended).toEqual(['a behaviour']);
    services?.get(FlowEvents).emit('nodesInitialized', undefined);
    expect(heard).toEqual([]);
    component.second.set(true);
    await fixture.whenStable();
    expect(probe('second').scope).toBe(probe('beside').scope);
    expect(probe('second').id?.()).not.toBe('first');
    expect(options?.get('maxZoom')()).toBe(2);
    expect(options?.get('nodesDraggable')()).toBe(true);
  });

  it('starts nothing without a flow', () => {
    TestBed.configureTestingModule({ providers: [provideFlowBehavior(() => expect.unreachable())] });
    const scope = new FlowScope(TestBed.inject(Injector));
    scope.start();
    scope.destroy();
  });

  it('attaches and schedules nothing of its own on the server', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        // The measurer starts with the flow and has an effect, for which Angular plans a pass of its own.
        { provide: FLOW_OVERRIDES, useValue: [provideFake(FlowMeasurer)] },
      ],
    });
    // How Angular itself knows; `afterNextRender` does nothing then.
    vi.stubGlobal('ngServerMode', true);
    const element = new ElementRef(document.createElement('div'));
    const spies = [
      ...(['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const).map((name) =>
        vi.spyOn(globalThis, name),
      ),
      vi.spyOn(EventTarget.prototype, 'addEventListener'),
    ];
    const scope = new FlowScope(TestBed.inject(Injector));
    scope.claim(element);
    scope.start();
    // The services of this work package; the others are made when somebody needs them.
    for (const contract of [FlowOptions, FlowEvents, FlowTransactions, FlowDiagnostics]) {
      expect(scope.injector.get<unknown>(contract)).toBeDefined();
    }
    scope.destroy();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is there on the server, which has no browser', async () => {
    const written: (number | undefined)[] = [];
    /** Uses the services of this work package, which are made when they are needed. */
    const write = () => {
      const { events, nodes, transactions } = injectFlowRuntime();
      events.on('transaction', ({ nodeChanges }) => written.push(nodeChanges.length));
      nodes.setNodes(gridNodes(1));
      transactions.commit({ nodeChanges: [{ id: 'n0', type: 'select', selected: true }] });
    };
    @Component({ selector: 'app-id', template: 'rendered in {{ id() }}' })
    class ShowId {
      readonly id = inject(FLOW_ID);
    }
    @Component({
      selector: 'app-server-page',
      imports: [FlowProvider, Probe, ShowId, WlFlow],
      template: `
        <wl-flow-provider [initialNodes]="nodes" [initialWidth]="800">
          <div wlFlow id="served"><app-probe name="served" /><app-id /></div>
        </wl-flow-provider>
      `,
    })
    class ServerPage {
      readonly nodes = gridNodes(1);
    }
    const html = await renderOnServer(ServerPage, [fakes, provideFlowBehavior(write)]);
    expect(html).toContain('rendered in served');
    expect(written).toEqual([1]);
  });
});

describe('injectFlowRuntime', () => {
  it('says what is missing without a flow', () => {
    expect(() => TestBed.runInInjectionContext(injectFlowRuntime)).toThrow('wl-flow-provider');
  });
});

describe('FlowProvider', () => {
  it('starts with its initial values, until the flow inside has its own', async () => {
    @Component({
      imports: [FlowProvider, Probe, WlFlow],
      template: `
        <wl-flow-provider
          [initialNodes]="nodes"
          [initialEdges]="edges"
          [initialWidth]="800"
          initialHeight="600"
          [initialMinZoom]="0.1"
          [initialMaxZoom]="4"
          [initialFitViewOptions]="{ padding: 0.2 }"
        >
          <app-probe name="beside" />
          <div wlFlow [maxZoom]="3"></div>
        </wl-flow-provider>
      `,
    })
    class Seeded {
      readonly nodes = gridNodes(2);
      readonly edges = chainEdges(this.nodes);
    }
    await render(Seeded, [fakes]);
    const runtime = probe('beside').runtime;
    expect(runtime?.nodes.ids()).toEqual(['n0', 'n1']);
    expect(runtime?.edges.ids()).toEqual(['e0']);
    const names = ['width', 'height', 'minZoom', 'maxZoom', 'fitView', 'fitViewOptions'] as const;
    expect(names.map((name) => runtime?.options.get(name)())).toEqual([800, 600, 0.1, 3, true, { padding: 0.2 }]);
  });

  it('asks for no fit view on its own', async () => {
    @Component({
      imports: [FlowProvider, Probe],
      template: '<wl-flow-provider><app-probe name="beside" /></wl-flow-provider>',
    })
    class Plain {}
    await render(Plain);
    expect(probe('beside').runtime?.options.get('fitView')()).toBe(false);
  });
});
