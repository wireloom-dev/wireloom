import {
  Component,
  DestroyRef,
  Directive,
  ErrorHandler,
  Injector,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
  type OnInit,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/kernel';
import { FlowDiagnostics, FlowTransactions, FlowWriter, NodesState, EdgesState, FlowOptions } from '../contracts';
import { WlEdge, WlEdgeView } from '../edge';
import { WlFlow } from '../flow';
import { WlNode, WlNodeView } from '../node';
import { FlowProvider } from '../scope/flow-provider';
import { RenderCounter, chainEdges, gridNodes, render, testNode } from '../testing-internal';

const writes = new RenderCounter();
/** What a write of a test does beyond being counted. */
let also: (id: string) => void = () => undefined;

const written = (id: string): void => {
  writes.count(id);
  also(id);
};

/** Counts how often the element of a node or an edge is written. */
@Directive({ selector: '[appWritten]' })
class Written implements OnInit {
  private readonly node = inject(WlNodeView, { self: true, optional: true });
  private readonly edge = inject(WlEdgeView, { self: true, optional: true });
  private readonly writer = inject(FlowWriter);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.node?.alsoWrite(() => {
      written(this.node?.id() ?? '');
    });
  }

  ngOnInit(): void {
    const id = this.edge?.id();
    if (id === undefined) return;
    this.destroyRef.onDestroy(
      this.writer.write('edge', id, () => {
        written(id);
      }),
    );
  }
}

/** Shows the nodes and edges of the flow around it. */
@Component({
  selector: 'app-elements',
  imports: [Written, WlEdgeView, WlNodeView],
  template: `
    @for (id of ids(); track id) {
      <section wlNodeView appWritten [id]="id" [attr.data-id]="id"><ng-content /></section>
    }
    @for (id of edges.ids(); track id) {
      <svg><svg:g wlEdgeView appWritten [id]="id" /></svg>
    }
  `,
})
class Elements {
  readonly nodes = inject(NodesState);
  readonly edges = inject(EdgesState);
  readonly options = inject(FlowOptions);
  readonly transactions = inject(FlowTransactions);
  readonly injector = inject(Injector);
  /** The nodes to show; all of them without it. */
  readonly only = signal<readonly string[] | undefined>(undefined);
  readonly ids = () => this.only() ?? this.nodes.ids();
}

@Component({
  selector: 'app-flow',
  imports: [Elements, FlowProvider, WlFlow],
  template: `
    <wl-flow-provider [initialNodes]="nodes()" [initialEdges]="edges()">
      <div wlFlow [nodesDraggable]="draggable()"><app-elements /></div>
    </wl-flow-provider>
  `,
})
class Flow {
  readonly nodes = input<Node[]>([]);
  readonly edges = input<Edge[]>([]);
  readonly draggable = input(true);
  readonly elements = viewChild.required(Elements);
}

@Component({
  imports: [Flow],
  template: `
    @if (shown()) {
      <app-flow [nodes]="nodes" [edges]="edges" [draggable]="draggable()" />
    }
  `,
})
class Page {
  readonly shown = signal(true);
  readonly draggable = signal(true);
  readonly nodes = [...gridNodes(200), testNode('parent', 0, 0), testNode('child', 5, 5, { parentId: 'parent' })];
  readonly edges = [...chainEdges(this.nodes.slice(0, 200)), { id: 'family', source: 'child', target: 'n9' }];
  readonly flow = viewChild(Flow);
}

async function page() {
  const errors: unknown[] = [];
  const rendered = await render(Page, [
    { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
  ]);
  const { component, element, fixture } = rendered;
  const elements = (): Elements => {
    const flow = component.flow();
    if (!flow) throw new Error('No flow.');
    return flow.elements();
  };
  const first = writes.take();
  return {
    ...rendered,
    errors,
    first,
    elements,
    /** What is written because of a change. */
    after: async (change: (elements: Elements) => void) => {
      change(elements());
      await fixture.whenStable();
      return writes.take();
    },
    place: (id: string) => element(`[data-id="${id}"]`).style.transform,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  also = () => undefined;
  writes.take();
});

describe('what a change writes (one writer per flow)', () => {
  it('is everything once in the first render', async () => {
    const { component, first } = await page();
    expect(Object.keys(first)).toHaveLength(component.nodes.length + component.edges.length);
    expect(new Set(Object.values(first))).toEqual(new Set([1]));
  });

  it('is the node and its edges when it moves, and the node alone when it stays', async () => {
    const { after, place } = await page();
    expect(
      await after(({ nodes }) => {
        nodes.updateNode('n5', { position: { x: 1, y: 2 } });
      }),
    ).toEqual({ n5: 1, e4: 1, e5: 1 });
    expect(place('n5')).toBe('translate(1px, 2px)');
    expect(
      await after(({ nodes }) => {
        nodes.updateNodeData('n5', { label: 'x' });
      }),
    ).toEqual({ n5: 1 });
    expect(
      await after(({ edges }) => {
        edges.updateEdge('e7', { animated: true });
      }),
    ).toEqual({ e7: 1 });
  });

  it('is told to the debug log in development, as two numbers', async () => {
    const { after, elements } = await page();
    const log = vi.spyOn(elements().injector.get(FlowDiagnostics), 'log');
    await after(({ nodes }) => {
      nodes.updateNode('n5', { position: { x: 1, y: 2 } });
    });
    expect(log.mock.calls.filter(([topic]) => topic === 'written')).toEqual([['written', 1, 2]]);
  });

  it('is written and told to nobody in production', async () => {
    vi.stubGlobal('ngDevMode', false);
    const { after, elements, place } = await page();
    const log = vi.spyOn(elements().injector.get(FlowDiagnostics), 'log');
    await after(({ nodes }) => {
      nodes.updateNode('n5', { position: { x: 1, y: 2 } });
    });
    expect(place('n5')).toBe('translate(1px, 2px)');
    expect(log.mock.calls.filter(([topic]) => topic === 'written')).toEqual([]);
  });

  it('is what hangs below a parent too', async () => {
    const { after, place } = await page();
    expect(
      await after(({ nodes }) => {
        nodes.updateNode('parent', { position: { x: 10, y: 10 } });
      }),
    ).toEqual({ parent: 1, child: 1, family: 1 });
    expect(place('child')).toBe('translate(15px, 15px)');
  });

  it('is every node for an option of all nodes, and no edge', async () => {
    const { after, component } = await page();
    const counts = await after(() => {
      component.draggable.set(false);
    });
    expect(Object.keys(counts)).toHaveLength(component.nodes.length);
    expect(new Set(Object.values(counts))).toEqual(new Set([1]));
  });

  it('is nothing when nothing is different', async () => {
    const { after, component } = await page();
    const { position } = component.nodes[5] ?? {};
    expect(
      await after(({ nodes }) => {
        nodes.setNodes((all) => [...all]);
      }),
    ).toEqual({});
    const counts = await after(({ nodes, transactions }) => {
      transactions.transact(() => {
        nodes.updateNode('n5', { position: { x: 9, y: 9 } });
        nodes.updateNode('n5', { ...(position && { position }) });
      });
    });
    expect(counts).toEqual({});
  });

  it('is each element once for a transaction, however many steps it has', async () => {
    const { after } = await page();
    const counts = await after(({ nodes, transactions }) => {
      transactions.transact(() => {
        for (let x = 0; x < 100; x++) nodes.updateNode('n5', { position: { x, y: 0 } });
      });
    });
    expect(counts).toEqual({ n5: 1, e4: 1, e5: 1 });
  });

  it('is never a draft', async () => {
    const { after, place } = await page();
    const before = place('n5');
    const counts = await after(({ nodes, transactions }) => {
      transactions.transact(() => {
        nodes.updateNode('n5', { position: { x: 7, y: 7 } });
        TestBed.tick();
        expect(place('n5')).toBe(before);
        expect(writes.take()).toEqual({});
      });
    });
    expect(counts).toEqual({ n5: 1, e4: 1, e5: 1 });
    expect(place('n5')).toBe('translate(7px, 7px)');
  });
});

describe('elements that come and go', () => {
  it('show what has changed while they were away, and cost nothing then', async () => {
    const { after, elements, fixture, host, place } = await page();
    elements().only.set(['n1', 'n2']);
    await fixture.whenStable();
    expect(host.querySelectorAll('section')).toHaveLength(2);
    writes.take();
    expect(
      await after(({ nodes }) => {
        nodes.updateNode('n9', { position: { x: 3, y: 4 } });
      }),
    ).toEqual({ e8: 1, e9: 1, family: 1 });
    expect(
      await after(({ only }) => {
        only.set(['n9']);
      }),
    ).toEqual({ n9: 1 });
    expect(place('n9')).toBe('translate(3px, 4px)');
  });

  it('are not written once the node has gone, and are again when it is back', async () => {
    const { after, elements } = await page();
    elements().only.set(['n5']);
    await after(() => undefined);
    const node = elements().nodes.node('n5');
    await after(({ nodes }) => {
      nodes.setNodes((all) => all.filter(({ id }) => id !== 'n5'));
    });
    expect(
      await after(({ nodes }) => {
        nodes.updateNode('n5', { position: { x: 1, y: 1 } });
      }),
    ).toEqual({});
    expect(
      node &&
        (await after(({ nodes }) => {
          nodes.addNodes(node);
        })),
    ).toMatchObject({ n5: 1 });
  });

  it('show another node when their id is another one', async () => {
    @Component({
      selector: 'app-one',
      imports: [FlowProvider, WlFlow, Written, WlNodeView],
      template: `
        <wl-flow-provider [initialNodes]="nodes">
          <div wlFlow><section wlNodeView appWritten [id]="id()"></section></div>
        </wl-flow-provider>
      `,
    })
    class One {
      readonly id = signal('a');
      readonly nodes = [testNode('a', 1, 1), testNode('b', 2, 2)];
      readonly state = viewChild.required(WlFlow, { read: NodesState });
    }
    const { component, element, fixture } = await render(One);
    component.id.set('b');
    await fixture.whenStable();
    expect(element('section').style.transform).toBe('translate(2px, 2px)');
    writes.take();
    component.state().updateNode('a', { position: { x: 5, y: 5 } });
    await fixture.whenStable();
    expect(writes.take()).toEqual({});
    component.state().updateNode('b', { position: { x: 6, y: 6 } });
    await fixture.whenStable();
    expect(writes.take()).toEqual({ b: 1 });
    expect(element('section').style.transform).toBe('translate(6px, 6px)');
  });

  it('may be the nodes and edges of a template', async () => {
    @Component({
      imports: [WlEdge, WlFlow, WlNode, Written],
      template: `
        <div wlFlow>
          @for (id of ['a', 'b', 'c']; track id) {
            <section
              wlNode
              appWritten
              [id]="id"
              [position]="{ x: id === 'a' ? x() : 0, y: 0 }"
              [width]="10"
              [height]="10"
            ></section>
          }
          <svg><svg:g wlEdge appWritten id="ab" source="a" target="b" /></svg>
          <svg><svg:g wlEdge appWritten id="bc" source="b" target="c" /></svg>
        </div>
      `,
    })
    class Declared {
      readonly x = signal(0);
    }
    const { component, element, fixture } = await render(Declared);
    writes.take();
    component.x.set(40);
    await fixture.whenStable();
    expect(writes.take()).toEqual({ a: 1, ab: 1 });
    expect(element('section').style.transform).toContain('40px');
  });
});

describe('a flow and its writer', () => {
  it('go together in the middle of a pass', async () => {
    const { after, errors, fixture } = await page();
    also = (id) => {
      if (id === 'n1') fixture.destroy();
    };
    expect(
      await after(({ nodes }) => {
        nodes.setNodes((all) => all.map((node) => ({ ...node, selected: true })));
      }),
    ).toEqual({ n0: 1, n1: 1 });
    expect(errors).toEqual([]);
  });

  it('come back in an @if with a writer of their own', async () => {
    const { after, component, elements, errors, fixture, host, place } = await page();
    const gone = elements();
    component.shown.set(false);
    await fixture.whenStable();
    expect(host.querySelector('section')).toBeNull();
    component.shown.set(true);
    await fixture.whenStable();
    writes.take();
    expect(
      await after(({ nodes }) => {
        nodes.updateNode('n0', { position: { x: 8, y: 8 } });
      }),
    ).toEqual({ n0: 1, e0: 1 });
    expect(place('n0')).toBe('translate(8px, 8px)');
    expect(elements()).not.toBe(gone);
    expect(errors).toEqual([]);
  });

  it('go on when a write throws, which the ErrorHandler hears', async () => {
    const { after, errors, place } = await page();
    const error = new Error('no');
    also = (id) => {
      if (id === 'n1') throw error;
    };
    const counts = await after(({ nodes }) => {
      nodes.setNodes((all) => all.map((node) => ({ ...node, position: { x: 1, y: 1 } })));
    });
    expect(counts).toMatchObject({ n0: 1, n1: 1, n2: 1, n199: 1, e0: 1 });
    expect(place('n199')).toBe('translate(1px, 1px)');
    expect(errors).toEqual([error]);
  });

  it('hear nothing of another flow, beside them or around them', async () => {
    @Component({
      imports: [Elements, Flow, FlowProvider, WlFlow],
      template: `
        <wl-flow-provider [initialNodes]="outer">
          <div wlFlow>
            <app-elements><app-flow [nodes]="inner" /></app-elements>
          </div>
        </wl-flow-provider>
        <app-flow [nodes]="beside" />
      `,
    })
    class Several {
      readonly outer = [testNode('outer', 0, 0)];
      readonly inner = [testNode('inner', 0, 0)];
      readonly beside = [testNode('beside', 0, 0)];
      readonly around = viewChild.required(Elements);
      readonly flows = viewChildren(Flow);
    }
    const { component, fixture } = await render(Several);
    const [inner, beside] = component.flows().map((flow) => flow.elements());
    for (const [id, elements] of [
      ['outer', component.around()],
      ['inner', inner],
      ['beside', beside],
    ] as const) {
      writes.take();
      elements?.nodes.updateNode(id, { position: { x: 4, y: 4 } });
      await fixture.whenStable();
      expect(writes.take()).toEqual({ [id]: 1 });
    }
  });
});
