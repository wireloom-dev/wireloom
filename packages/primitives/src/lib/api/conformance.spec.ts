// Every inject function of the library, from every place that has an injection context inside a flow.
import {
  Component,
  Directive,
  HostAttributeToken,
  Injectable,
  PLATFORM_ID,
  inject,
  isSignal,
  runInInjectionContext,
  signal,
  viewChild,
  viewChildren,
  type Signal,
  type Type,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/kernel';
import * as api from '@wireloom/primitives';
import {
  FlowProvider,
  WlEdgeView,
  WlEdgeLayer,
  WlFlow,
  WlNodeView,
  WlPortal,
  WlPortalOutlet,
  injectChangeInterceptor,
  injectFlow,
  injectFlowEvent,
  injectFlowRuntime,
  provideFlow,
  provideFlowBehavior,
  type FlowRuntime,
} from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { createFlowInjector, renderOnServer } from '../testing-internal';
import { Arrays, row } from './flow-page.test-d';
import { startInit } from './start-init';

/** Compares what a function has returned with what it has to return in this flow. */
type Check = (flow: FlowRuntime) => void;
const reads =
  (result: Signal<unknown>, expected: (flow: FlowRuntime) => unknown): Check =>
  (flow) => {
    expect(isSignal(result)).toBe(true);
    expect(result()).toEqual(expected(flow));
  };
/** A listener hears its own flow. */
const hears =
  (heard: readonly unknown[], cause: (flow: FlowRuntime) => void): Check =>
  (flow) => {
    const before = heard.length;
    cause(flow);
    expect(heard).toHaveLength(before + 1);
  };
const event = new MouseEvent('click');

/** Each calls its function where it is called, and returns what to check later. */
const functions: Record<string, () => Check> = {
  injectFlow: () => {
    const result = api.injectFlow();
    return (flow) => {
      expect(result.id()).toBe(flow.options.get('id')());
      expect(result.commands).toBe(flow.commands);
    };
  },
  injectFlowRuntime: () => {
    const { nodes, viewport } = api.injectFlowRuntime();
    return (flow) => {
      expect([nodes === flow.nodes, viewport === flow.viewport]).toEqual([true, true]);
    };
  },
  injectNodes: () => reads(api.injectNodes(), ({ nodes }) => nodes.list()),
  injectNode: () => reads(api.injectNode('a'), ({ nodes }) => nodes.node('a')),
  injectInternalNode: () => reads(api.injectInternalNode('a'), ({ nodes }) => nodes.internalNode('a')),
  injectInternalNodes: () => reads(api.injectInternalNodes(), ({ nodes }) => [...nodes.lookup().values()]),
  injectNodesData: () =>
    reads(api.injectNodesData('a'), ({ nodes }) => ({ id: 'a', type: undefined, data: nodes.node('a')?.data })),
  injectNodesInitialized: () => reads(api.injectNodesInitialized(), ({ nodes }) => nodes.nodesInitialized()),
  injectEdges: () => reads(api.injectEdges(), ({ edges }) => edges.list()),
  injectEdge: () => reads(api.injectEdge('ab'), ({ edges }) => edges.edge('ab')),
  injectEdgesData: () => reads(api.injectEdgesData('ab'), ({ edges }) => edges.edge('ab')),
  injectNodeConnections: () =>
    reads(api.injectNodeConnections({ id: 'a' }), ({ edges }) => edges.connections({ nodeId: 'a' })),
  injectViewport: () => reads(api.injectViewport(), ({ viewport }) => viewport.viewport()),
  injectViewportInitialized: () =>
    reads(api.injectViewportInitialized(), ({ viewport }) => viewport.initialized()),
  injectConnection: () => reads(api.injectConnection(), ({ connection }) => connection.connection()),
  injectInteraction: () => {
    const result = api.injectInteraction();
    return ({ interaction }) => {
      expect(result).toBe(interaction);
    };
  },
  injectFlowCommands: () => {
    const result = api.injectFlowCommands();
    return ({ commands }) => {
      expect(result).toBe(commands);
    };
  },
  injectKeyPress: () => reads(api.injectKeyPress('a'), () => false),
  injectUpdateNodeInternals: () => {
    const update = api.injectUpdateNodeInternals();
    return ({ measurer }) => {
      const request = vi.spyOn(measurer, 'request');
      update('a');
      expect(request).toHaveBeenCalledExactlyOnceWith(['a']);
      request.mockRestore();
    };
  },
  injectFlowEvent: () => {
    const heard: unknown[] = [];
    api.injectFlowEvent('paneClick', (payload) => heard.push(payload));
    return hears(heard, ({ events }) => {
      events.emit('paneClick', event);
    });
  },
  injectOnSelectionChange: () => {
    const heard: unknown[] = [];
    api.injectOnSelectionChange((selection) => heard.push(selection));
    return hears(heard, ({ events }) => {
      events.emit('selectionChange', { nodes: [], edges: [] });
    });
  },
  injectOnViewportChange: () => {
    const heard: unknown[] = [];
    api.injectOnViewportChange({ onEnd: (viewport) => heard.push(viewport) });
    return hears(heard, ({ events, viewport }) => {
      events.emit('moveEnd', { event: null, viewport: viewport.viewport() });
    });
  },
  injectChangeInterceptor: () => {
    const heard: unknown[] = [];
    api.injectChangeInterceptor((changes, next) => {
      heard.push(changes);
      next(changes);
    });
    return hears(heard, ({ nodes }) => {
      nodes.updateNodeData('a', { version: heard.length });
    });
  },
};
/** These need more than a flow around them. */
const inNode: Record<string, () => Check> = {
  injectNodeId: () => reads(api.injectNodeId(), () => 'a'),
  injectNodeContext: () => reads(api.injectNodeContext().id, () => 'a'),
};
const inEdge: Record<string, () => Check> = {
  injectEdgeContext: () => reads(api.injectEdgeContext().id, () => 'ab'),
};

const places = new Map<string, Record<string, Check>>();
const callAll = (place: string, calls = functions): void => {
  places.set(place, Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, call()])));
};

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    callAll(inject(new HostAttributeToken('place')));
  }
}
@Directive({ selector: '[appProbe]' })
class ProbeDirective {
  constructor() {
    callAll(inject(new HostAttributeToken('appProbe')));
  }
}
@Directive()
class ProbeHostDirective {
  constructor() {
    callAll(`a host directive of ${inject(new HostAttributeToken('name'))}`);
  }
}
@Component({ selector: 'app-composed', hostDirectives: [ProbeHostDirective], template: '' })
class Composed {}

@Injectable()
class ProbeService {
  constructor() {
    callAll('a service provided in the flow');
  }
}
@Component({ selector: 'app-with-service', providers: [ProbeService], template: '' })
class WithService {
  readonly service = inject(ProbeService);
}

@Component({ selector: 'app-node', template: '' })
class CustomNode {
  constructor() {
    callAll('a custom node', { ...functions, ...inNode });
  }
}
@Component({ selector: 'g[appEdge]', template: '' })
class CustomEdge {
  constructor() {
    callAll('a custom edge', { ...functions, ...inEdge });
  }
}

/** The options of `provideWireloom()` for the flows below this element. */
@Directive({
  selector: '[appBehaviour]',
  providers: [
    provideFlowBehavior(() => {
      callAll('a behaviour of the flow');
    }),
  ],
})
class WithBehaviour {}

/** Nothing here belongs to the flow next to it, so a function that reaches the wrong flow is found out. */
@Component({
  selector: 'app-decoy',
  imports: [Arrays, WlFlow],
  template: '<div wlFlow id="decoy" appArrays [nodes]="nodes"></div>',
})
class Decoy {
  readonly nodes: Node[] = [{ id: 'a', position: { x: 9, y: 9 }, data: { label: 'decoy' } }];
}

@Component({
  imports: [
    Arrays,
    Composed,
    CustomEdge,
    CustomNode,
    Decoy,
    FlowProvider,
    Probe,
    ProbeDirective,
    WithBehaviour,
    WithService,
    WlEdgeView,
    WlEdgeLayer,
    WlFlow,
    WlNodeView,
    WlPortal,
    WlPortalOutlet,
  ],
  template: `
    <app-decoy />
    <wl-flow-provider appBehaviour>
      <app-probe place="a sibling under wl-flow-provider" />
      <div wlFlow id="mine" appArrays [nodes]="nodes" [edges]="edges" appProbe="a directive on the flow">
        <aside><app-probe place="a component" /></aside>
        <i appProbe="a directive"></i>
        <app-composed name="a component" />
        <app-with-service />
        <svg wlEdgeLayer>
          <svg:g wlEdgeView id="ab"><svg:g appEdge></svg:g></svg:g>
        </svg>
        <section wlNodeView id="a">
          <app-node />
          <app-probe *wlPortal="'root'" place="a portal" />
        </section>
        <div wlPortalOutlet="root"></div>
      </div>
    </wl-flow-provider>
  `,
})
class Page {
  readonly nodes: Node[] = row().nodes;
  readonly edges: Edge[] = row().edges;
}

/** A component that is a flow by declaration. */
@Component({
  selector: 'app-editor',
  hostDirectives: [
    { directive: WlFlow, inputs: ['id'] },
    { directive: Arrays, inputs: ['nodes', 'edges'] },
    ProbeHostDirective,
  ],
  template: '',
})
class Editor {
  constructor() {
    callAll('the flow component itself');
  }
}
@Component({
  imports: [Decoy, Editor],
  template: '<app-decoy /><app-editor id="mine" name="the flow component" [nodes]="nodes" [edges]="edges" />',
})
class EditorPage extends Page {}

/** A component with a flow in its template sees it when it provides the services the flow then takes. */
@Component({
  imports: [Arrays, WlFlow],
  providers: [provideFlow()],
  template: '<div wlFlow id="mine" appArrays [nodes]="nodes" [edges]="edges"></div>',
})
class Around extends Page {
  readonly inside = viewChild.required(WlFlow);
  readonly flow = api.injectFlow();
  constructor() {
    super();
    callAll('the component around the flow');
  }
}

function open<T>(component: Type<T>) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(component);
  const { runtime } = FlowHarness.find(fixture, component.name === 'Around' ? undefined : 'mine');
  return { fixture, runtime };
}

describe('every inject function', () => {
  beforeEach(() => {
    places.clear();
  });

  it('is in this suite', () => {
    const exported = Object.keys(api).filter((name) => /^inject[A-Z]/.test(name) && name !== 'injectExtensions');
    expect(Object.keys({ ...functions, ...inNode, ...inEdge }).sort()).toEqual(exported.sort());
  });

  it.each([
    [
      Page,
      [
        'a sibling under wl-flow-provider',
        'a behaviour of the flow',
        'a directive on the flow',
        'a component',
        'a directive',
        'a host directive of a component',
        'a service provided in the flow',
        'a custom edge',
        'a custom node',
        'a portal',
      ],
    ],
    [EditorPage, ['a host directive of the flow component', 'the flow component itself']],
    [Around, ['the component around the flow']],
  ])('returns the value of the flow around it, everywhere in %o', async (page, expected) => {
    const { fixture, runtime } = open(page);
    await fixture.whenStable();
    expect(runtime.nodes.node('a')?.data).toEqual({ label: 'a' });
    expect([...places.keys()].sort()).toEqual([...expected].sort());
    for (const [place, checks] of places) {
      for (const [name, check] of Object.entries(checks)) {
        expect(() => {
          check(runtime);
        }, `${name}() in ${place}`).not.toThrow();
      }
    }
    const counts = [...places.values()].map((checks) => Object.keys(checks).length);
    expect(Math.min(...counts)).toBe(Object.keys(functions).length);
  });

  it.each(Object.keys(functions).filter((name) => name !== 'injectKeyPress'))(
    'needs a flow around the caller: %s',
    (name) => {
      expect(() => TestBed.runInInjectionContext(() => functions[name]?.())).toThrow('wl-flow-provider');
    },
  );

  it('says what is missing outside of a flow', () => {
    expect(() => TestBed.runInInjectionContext(injectFlow)).toThrow('wl-flow-provider');
    expect(() => TestBed.runInInjectionContext(injectFlowRuntime)).toThrow('wl-flow-provider');
  });
});

describe('injectFlow', () => {
  it('is the instance a template reference has', async () => {
    @Component({ selector: 'app-inside', template: '' })
    class Inside {
      readonly flow = injectFlow();
    }
    @Component({
      imports: [Inside, WlFlow],
      template: '<div wlFlow #flow="wlFlow"><app-inside #inside />{{ flow.instance === inside.flow }}</div>',
    })
    class Template {
      readonly flow = viewChild.required(WlFlow);
      readonly inside = viewChild.required(Inside);
    }
    const fixture = TestBed.createComponent(Template);
    await fixture.whenStable();
    const { flow, inside } = fixture.componentInstance;
    expect(flow().instance).toBe(inside().flow);
    expect((fixture.nativeElement as HTMLElement).textContent).toBe('true');
  });

  it('is the same in the component whose template has the flow, and in the one that is the flow', () => {
    const around = open(Around).fixture.componentInstance;
    expect(around.flow).toBe(around.inside().instance);
    @Component({ hostDirectives: [WlFlow], template: '' })
    class Whole {
      readonly flow = injectFlow();
      readonly directive = inject(WlFlow);
    }
    const { flow, directive } = TestBed.createComponent(Whole).componentInstance;
    expect(flow).toBe(directive.instance);
  });

  it('is one object for 10,000 components', async () => {
    @Component({ selector: 'app-item', template: '' })
    class Item {
      readonly flow = injectFlow();
    }
    @Component({
      imports: [Item, WlFlow],
      template: '<div wlFlow>@for (item of items; track item) {<app-item />}</div>',
    })
    class Many {
      readonly items = Array.from({ length: 10_000 }, (_, index) => index);
      readonly rendered = viewChildren(Item);
    }
    const fixture = TestBed.createComponent(Many);
    await fixture.whenStable();
    const rendered = fixture.componentInstance.rendered();
    expect(rendered).toHaveLength(10_000);
    expect(new Set(rendered.map(({ flow }) => flow)).size).toBe(1);
  }, 60_000);
});

describe('what is registered from a node', () => {
  it('goes with it: 1,000 nodes leave nothing behind', async () => {
    let intercepted = 0;
    @Component({ selector: 'app-listening', template: '' })
    class Listening {
      constructor() {
        injectFlowEvent('nodeClick', () => undefined);
        injectChangeInterceptor((changes, next) => {
          intercepted += 1;
          next(changes);
        });
      }
    }
    @Component({
      imports: [Arrays, Listening, WlFlow, WlNodeView],
      template: `
        <div wlFlow id="mine" appArrays [nodes]="nodes()">
          @for (node of nodes(); track node.id) {
            <section wlNodeView [id]="node.id"><app-listening /></section>
          }
        </div>
      `,
    })
    class Many {
      readonly nodes = signal<Node[]>([]);
    }
    const { fixture, runtime } = open(Many);
    await fixture.whenStable();
    const [idle] = [runtime.events.handlers('nodeClick')];
    fixture.componentInstance.nodes.set(
      Array.from({ length: 1000 }, (_, index) => ({ id: `n${index.toString()}`, position: { x: 0, y: 0 }, data: {} })),
    );
    await fixture.whenStable();
    expect(runtime.events.handlers('nodeClick')).toBe(idle + 1000);
    intercepted = 0;
    runtime.nodes.updateNodeData('n0', { seen: true });
    expect(intercepted).toBe(1000);

    fixture.componentInstance.nodes.set([]);
    await fixture.whenStable();
    expect(runtime.events.handlers('nodeClick')).toBe(idle);
    intercepted = 0;
    runtime.nodes.addNodes({ id: 'last', position: { x: 0, y: 0 }, data: {} });
    expect(intercepted).toBe(0);
  }, 60_000);
});

describe('on the server', () => {
  it('nothing is attached or scheduled, and the document is what was rendered', async () => {
    @Component({ selector: 'app-saved', template: '{{ saved() }}' })
    class Saved {
      private readonly flow = injectFlow();
      protected readonly saved = () => JSON.stringify(this.flow.toObject());
    }
    @Component({
      selector: 'app-served',
      imports: [Arrays, Saved, WlFlow, WlNodeView],
      template: `
        <div wlFlow appArrays [nodes]="nodes" [edges]="edges" [defaultViewport]="viewport">
          <section wlNodeView id="b"></section>
          <app-saved />
        </div>
      `,
    })
    class Served {
      readonly nodes = row().nodes;
      readonly edges = row().edges;
      readonly viewport = { x: 5, y: 6, zoom: 0.5 };
    }
    const html = await renderOnServer(Served);
    const saved = /<app-saved[^>]*>(.*)<\/app-saved>/.exec(html)?.[1]?.replaceAll('&quot;', '"') ?? '';
    expect(JSON.parse(saved)).toEqual({ ...row(), viewport: { x: 5, y: 6, zoom: 0.5 } });
    expect(html).toContain('translate(200px,0px)');
  });

  it('the instance and its functions touch no timer and no listener', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    vi.stubGlobal('ngServerMode', true);
    const spies = [
      ...(['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const).map((name) =>
        vi.spyOn(globalThis, name),
      ),
      vi.spyOn(EventTarget.prototype, 'addEventListener'),
    ];
    try {
      const injector = createFlowInjector();
      const [flow, ready] = runInInjectionContext(injector, () => {
        startInit();
        return [injectFlow(), api.injectViewportInitialized()] as const;
      });
      expect(flow.toObject()).toEqual({ nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } });
      expect(ready()).toBe(false);
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });
});
