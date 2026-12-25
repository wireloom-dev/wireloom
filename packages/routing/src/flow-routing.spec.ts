import { APP_ID, Component, Directive, ErrorHandler, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import {
  Wireloom,
  applyEdgeChanges,
  applyNodeChanges,
  provideWireloom,
  type CommittedTransaction,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
} from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import type { EdgeRoute, EdgeRouter, RouteRequest } from './edge-router';
import { withEdgeRouting, type EdgeRoutingOptions } from './flow-routing';
import { orthogonalRouter } from './orthogonal-router';
import { workerRouter } from '@wireloom/routing/worker';

/** The shipped router with a list of what it was asked. With `hold` the answers wait until they are let go. */
class Counting implements EdgeRouter {
  readonly asked: RouteRequest[] = [];
  readonly release = vi.fn();
  hold = false;
  private readonly inner = orthogonalRouter();
  private waiting: (() => void)[] = [];

  route(request: RouteRequest): EdgeRoute | null | Promise<EdgeRoute | null> {
    this.asked.push(request);
    const route = this.inner.route(request);
    if (!this.hold) return route;
    return new Promise((resolve) => {
      this.waiting.push(() => {
        resolve(route);
      });
    });
  }
  ids(): string[] {
    return this.asked.splice(0).map(({ id }) => id);
  }
  isAsked(): boolean {
    return this.waiting.length > 0;
  }
  letGo() {
    for (const go of this.waiting.splice(0)) go();
  }
}

const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: {},
  ...more,
});
const routed = (id: string, source: string, target: string, more: Partial<Edge> = {}): Edge => ({
  id,
  source,
  target,
  type: 'routed',
  ...more,
});

const bound = '[(nodes)]="nodes" [(edges)]="edges"';

/** `a` above `b`, joined by an edge, with `o` beside the line between them. A node is 150 by 40. */
@Directive()
abstract class Page {
  readonly nodes = signal<Node[]>([node('a', 0, 0), node('b', 0, 400), node('o', 400, 200)]);
  readonly edges = signal<Edge[]>([routed('ab', 'a', 'b')]);
}
@Component({ imports: [Wireloom], template: `<wire-loom ${bound} />` })
class Plain extends Page {}
/** The application applies the changes itself. `edit` may change them first. */
@Component({
  imports: [Wireloom],
  template: `<wire-loom
    controlled
    [nodes]="nodes()"
    [edges]="edges()"
    (nodeChanges)="move($event)"
    (edgeChanges)="lead($event)"
  />`,
})
class Controlled extends Page {
  readonly heard: string[] = [];
  takes = true;
  move(changes: NodeChangeset) {
    this.nodes.update((all) => applyNodeChanges(all, changes));
  }
  lead(changes: EdgeChangeset) {
    this.heard.push(...changes.toArray().map(({ id }) => id));
    if (this.takes) this.edges.update((all) => applyEdgeChanges(all, changes));
  }
}
@Component({
  imports: [Wireloom],
  template: `<wire-loom ${bound} (nodeChanges)="hear($event)" (edgeChanges)="edit($event)" />`,
})
class Editing extends Page {
  hear: (changes: NodeChangeset) => void = () => undefined;
  edit: (changes: EdgeChangeset) => void = () => undefined;
}
@Component({
  imports: [Wireloom],
  template: `@if (on()) {
    <wire-loom ${bound} />
  }`,
})
class Switched extends Page {
  readonly on = signal(true);
}

async function open<T extends Page>(
  page: Type<T>,
  { router = new Counting(), options, prepare }: Partial<Setup<T>> = {},
) {
  TestBed.configureTestingModule({
    providers: [provideWireloomTesting(), provideWireloom(withEdgeRouting({ routed: router }, options))],
  });
  const fixture = TestBed.createComponent(page);
  prepare?.(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => steps.push(step));
  const points = (id = 'ab') => flow.runtime.edges.edge(id)?.pathOptions?.points;
  const root = fixture.nativeElement as HTMLElement;
  return { page: fixture.componentInstance, flow, fixture, router, steps, points, root };
}
/** Lets answers go until nobody asks any more. */
async function answered(flow: FlowHarness, router: Counting) {
  do {
    router.letGo();
    // An answer comes in one round, and what it leaves open is asked for in the next.
    await flow.settle();
    await flow.settle();
  } while (router.isAsked());
}
interface Setup<T> {
  readonly router: Counting;
  readonly options: EdgeRoutingOptions;
  readonly prepare: (page: T) => void;
}

/** The way around `o` when that is moved onto the line. */
const around = [
  { x: 75, y: 180 },
  { x: 170, y: 180 },
  { x: 170, y: 377 },
  { x: 75, y: 377 },
];

describe('withEdgeRouting', () => {
  it('leads an edge of a registered type around a node, and leaves the others alone', async () => {
    const { points, page, root } = await open(Plain, {
      prepare: ({ nodes, edges }) => {
        nodes.update((all) => [...all.slice(0, 2), node('o', 0, 200)]);
        edges.update((all) => [...all, { id: 'plain', source: 'a', target: 'b' }]);
      },
    });
    expect(points()).toHaveLength(4);
    expect(page.edges()[0]?.pathOptions?.points).toEqual(points());
    expect(points('plain')).toBeUndefined();
    expect(root.querySelectorAll('.angular-flow__edge-path')[0]?.getAttribute('d')).toContain('Q75,180');
  });

  it('writes the points in the step that moves a node, and the edge is hit where it is drawn', async () => {
    const { flow, points, steps } = await open(Plain);
    const { spatial } = flow.runtime;
    expect(points()).toEqual([]);
    expect(spatial.edgesAt({ x: 75, y: 220 }, 2)).toEqual(['ab']);

    await flow.node('o').dragTo({ x: 0, y: 200 });
    expect(points()).toEqual(around);
    expect(spatial.edgesAt({ x: 170, y: 220 }, 2)).toEqual(['ab']);
    expect(spatial.edgesAt({ x: 75, y: 220 }, 2)).toEqual([]);
    expect(steps).toHaveLength(1);
    expect(steps[0]?.edgeChanges).toHaveLength(1);
  });

  it('asks only for the edges near a node that moves', async () => {
    const router = new Counting();
    const { flow } = await open(Plain, {
      router,
      prepare: ({ nodes, edges }) => {
        const columns = Array.from({ length: 10 }, (_, index) => index);
        nodes.set([
          node('o', 200, 200),
          ...columns.flatMap((column) => [
            node(`a${String(column)}`, column * 500, 0),
            node(`b${String(column)}`, column * 500, 400),
          ]),
        ]);
        edges.set(columns.map((id) => routed(`e${String(id)}`, `a${String(id)}`, `b${String(id)}`)));
      },
    });
    expect(router.ids()).toHaveLength(10);
    await flow.node('o').dragTo({ x: 0, y: 200 });
    expect(new Set(router.ids())).toEqual(new Set(['e0']));
    // One that is far away from every edge asks for nothing.
    await flow.node('o').dragTo({ x: 250, y: 900 });
    router.ids();
    await flow.node('o').dragTo({ x: 250, y: 1200 });
    expect(router.ids()).toEqual([]);
    // Neither does a selection.
    flow.runtime.selection.select({ nodes: ['a1'], edges: ['e1'] });
    await flow.settle();
    expect(router.ids()).toEqual([]);
  });

  // The history of the plugins is tried in the examples: this package does not know it.
  it('brings the ways back with the inverse of a step and with the step itself, in one transaction each', async () => {
    const { flow, points, steps } = await open(Plain);
    await flow.node('o').dragTo({ x: 0, y: 200 });
    const [step] = steps.splice(0);
    if (!step) throw new Error('The drag was no step.');
    flow.runtime.transactions.commit(step.inverse, { origin: 'history' });
    await flow.settle();
    expect(points()).toEqual([]);
    flow.runtime.transactions.commit(step, { origin: 'history' });
    await flow.settle();
    expect(points()).toEqual(around);
    expect(steps).toHaveLength(2);
  });

  it('leads edges again when an array comes, and says that this is no step of the user', async () => {
    const { flow, page, points, steps } = await open(Plain);
    page.nodes.update((all) => all.map((one) => (one.id === 'o' ? { ...one, position: { x: 0, y: 200 } } : one)));
    await flow.settle();
    expect(points()).toEqual(around);
    expect(steps.map(({ meta }) => meta)).toEqual([expect.objectContaining({ origin: 'derived', label: 'route' })]);
    page.edges.set([routed('ab', 'a', 'b')]);
    await flow.settle();
    expect(points()).toEqual(around);
  });

  it('leaves no step when a cancelled drag has brought everything back', async () => {
    const { flow, points, steps } = await open(Plain);
    const live = flow.runtime.transactions.begin({});
    live.update({ nodeChanges: [{ id: 'o', type: 'position', position: { x: 0, y: 200 } }] });
    expect(points()).toEqual(around);
    live.rollback();
    await flow.settle();
    expect(points()).toEqual([]);
    expect(steps.filter(({ meta }) => meta.origin !== 'derived')).toEqual([]);
  });

  it('emits the points with the positions when the application applies the changes itself', async () => {
    const { flow, page, points } = await open(Controlled);
    expect(points()).toEqual([]);
    page.heard.length = 0;
    flow.runtime.nodes.updateNode('o', { position: { x: 0, y: 200 } });
    expect(page.heard).toEqual(['ab']);
    await flow.settle();
    expect(points()).toEqual(around);
    expect(page.edges()[0]?.pathOptions?.points).toEqual(around);
    expect(page.heard).toEqual(['ab']);
  });

  it('does not insist when the application never takes the points', async () => {
    const { flow, page, points } = await open(Controlled, {
      prepare: (it) => {
        it.takes = false;
      },
    });
    const { length } = page.heard;
    expect(length).toBeGreaterThan(0);
    page.nodes.update((all) => [...all, node('far', 5000, 0)]);
    await flow.settle();
    page.edges.update((all) => [...all]);
    await flow.settle();
    expect(page.heard.length).toBeLessThan(length + 2);
    expect(points()).toBeUndefined();
  });

  it('gives in to a handler that writes points of its own, and finds out when one refuses a move', async () => {
    const own = [{ x: 300, y: 300 }];
    const { flow, page, points } = await open(Editing);
    page.edit = (changes) => {
      if (changes.getForEdge('ab').length === 0) return;
      changes.add({ id: 'ab', type: 'update', item: { pathOptions: { points: own } } });
    };
    await flow.node('o').dragTo({ x: 0, y: 200 });
    expect(points()).toEqual(own);

    page.edit = () => undefined;
    page.hear = (changes) => {
      changes.removeForNode('a');
    };
    flow.runtime.nodes.updateNode('a', { position: { x: 300, y: 0 } });
    page.hear = () => undefined;
    await flow.node('o').dragTo({ x: 400, y: 200 });
    expect(points()).toEqual([]);
  });

  it('follows a handler that moves another node than it was told', async () => {
    const { flow, page, points } = await open(Editing);
    page.hear = (changes) => {
      page.hear = () => undefined;
      flow.runtime.nodes.updateNode('o', { position: { x: 0, y: 200 } });
      expect(changes.isEmpty()).toBe(false);
    };
    flow.runtime.nodes.updateNode('a', { position: { x: 1, y: 0 } });
    await flow.settle();
    expect(points()?.length).toBeGreaterThan(2);
  });

  it('follows edges and nodes that come, go, change their type or are hidden', async () => {
    const { flow, points, router } = await open(Plain, {
      prepare: ({ nodes }) => {
        nodes.update((all) => [...all.slice(0, 2), node('o', 0, 200)]);
      },
    });
    const { nodes, edges, transactions } = flow.runtime;
    expect(points()).toEqual(around);
    nodes.updateNode('o', { hidden: true });
    expect(points()).toEqual([]);
    nodes.updateNode('o', { hidden: false });
    expect(points()).toEqual(around);
    transactions.commit({ nodeChanges: [{ id: 'o', type: 'remove' }] });
    expect(points()).toEqual([]);
    nodes.addNodes(node('p', 0, 200));
    await flow.settle();
    expect(points()).toEqual(around);

    edges.addEdges([routed('ba', 'b', 'a'), { id: 'pa', source: 'p', target: 'a' }]);
    expect(points('ba')?.length).toBeGreaterThan(0);
    expect(points('pa')).toBeUndefined();
    edges.updateEdge('pa', { type: 'routed' });
    expect(points('pa')?.length).toBeGreaterThan(0);
    router.ids();
    edges.updateEdge('pa', { hidden: true });
    edges.updateEdge('ba', { type: 'straight' });
    transactions.commit({ edgeChanges: [{ id: 'ab', type: 'remove' }] });
    nodes.updateNode('p', { position: { x: 0, y: 150 } });
    await flow.settle();
    expect(router.ids()).toEqual([]);
  });

  it('takes the type of an edge from the default options', async () => {
    @Component({ imports: [Wireloom], template: `<wire-loom ${bound} [defaultEdgeOptions]="{ type: 'routed' }" />` })
    class Defaults extends Page {}
    const { flow, points } = await open(Defaults, {
      prepare: ({ edges }) => {
        edges.set([{ id: 'ab', source: 'a', target: 'b' }]);
      },
    });
    expect(points()).toEqual([]);
    flow.runtime.transactions.commit({
      edgeChanges: [{ id: 'ab', type: 'replace', item: { id: 'ab', source: 'a', target: 'o' } }],
    });
    expect(points()?.length).toBeGreaterThan(0);
  });

  it('goes around groups, and into the ones its nodes are in', async () => {
    const { flow, points, router } = await open(Plain, {
      prepare: ({ nodes }) => {
        nodes.set([
          node('g', 0, 0, { width: 400, height: 700 }),
          node('a', 100, 50, { parentId: 'g' }),
          node('b', 100, 550, { parentId: 'g' }),
          node('h', 600, 250, { width: 200, height: 100 }),
          node('o', 10, 10, { parentId: 'h' }),
        ]);
      },
    });
    expect(points()).toEqual([]);
    expect(router.asked.at(-1)?.obstacles.map(({ id }) => id)).not.toContain('g');
    // What is in a group moves with it.
    flow.runtime.nodes.updateNode('h', { position: { x: 120, y: 250 } });
    const way = points();
    expect(way).toHaveLength(4);
    flow.runtime.nodes.updateNode('g', { position: { x: 0, y: 100 } });
    await flow.settle();
    expect(router.asked.at(-1)).toMatchObject({ sourceY: 193, targetY: 647 });
  });

  it('passes over the nodes it is told not to avoid, and hears when that changes', async () => {
    const { flow, points } = await open(Plain, {
      options: { avoid: ({ data }) => data['ghost'] !== true },
      prepare: ({ nodes }) => {
        nodes.update((all) => [...all.slice(0, 2), node('o', 0, 200, { data: { ghost: true } })]);
      },
    });
    expect(points()).toEqual([]);
    flow.runtime.nodes.updateNodeData('o', { ghost: false });
    expect(points()).toEqual(around);
  });

  it('draws edges side by side and bridges where they cross, unless that is switched off', async () => {
    const prepare = ({ nodes, edges }: Plain) => {
      nodes.set([node('a', 0, 0), node('b', 0, 400), node('c', -400, 200), node('d', 500, 180)]);
      edges.set([routed('ab', 'a', 'b'), routed('ba', 'a', 'b'), routed('cd', 'c', 'd')]);
    };
    const { points } = await open(Plain, { prepare });
    const [one, two] = [points('ab'), points('ba')];
    expect([one?.length, two?.length].sort()).toEqual([0, 4]);
    expect(points('cd')?.filter((point) => 'bridge' in point)).toHaveLength(2);
    TestBed.resetTestingModule();
    const off = await open(Plain, { prepare, options: { gap: 0, bridge: 0 } });
    expect([off.points('ab'), off.points('ba')]).toEqual([[], []]);
    expect(off.points('cd')?.some((point) => 'bridge' in point)).toBe(false);
  });

  it('uses a router of an application in the same way', async () => {
    const elbow: EdgeRouter = { route: ({ targetX, sourceY }) => ({ points: [{ x: targetX, y: sourceY }] }) };
    TestBed.configureTestingModule({
      providers: [provideWireloomTesting(), provideWireloom(withEdgeRouting({ routed: elbow }))],
    });
    const fixture = TestBed.createComponent(Plain);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    await flow.node('b').dragTo({ x: 300, y: 400 });
    expect(flow.runtime.edges.edge('ab')?.pathOptions?.points).toEqual([{ x: 375, y: 43 }]);
  });

  it('draws the simple shape and reports once when a router fails', async () => {
    const handleError = vi.fn();
    const broken: EdgeRouter = {
      route: () => {
        throw new Error('no way');
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideWireloomTesting(),
        provideWireloom(withEdgeRouting({ routed: broken })),
        { provide: ErrorHandler, useValue: { handleError } },
      ],
    });
    const flow = FlowHarness.find(TestBed.createComponent(Plain));
    await flow.settle();
    await flow.node('b').dragTo({ x: 300, y: 400 });
    expect(flow.runtime.edges.edge('ab')?.pathOptions?.points).toEqual([
      { x: 75, y: 220 },
      { x: 375, y: 220 },
    ]);
    expect(handleError).toHaveBeenCalledTimes(1);
  });
});

describe('a router that answers later', () => {
  it('has its points written together, and the edge follows its nodes until then', async () => {
    const router = new Counting();
    const { flow, points, steps } = await open(Plain, { router });
    router.hold = true;
    await flow.node('b').dragTo({ x: 300, y: 400 });
    // It was straight, so there is nothing to stretch.
    expect(points()).toEqual([
      { x: 75, y: 220 },
      { x: 375, y: 220 },
    ]);
    // One question is open; the last place is asked for after its answer.
    expect(router.ids().length).toBeLessThan(3);
    steps.length = 0;
    await answered(flow, router);
    expect(router.asked.at(-1)).toMatchObject({ targetX: 375 });
    expect(points()).toEqual([
      { x: 75, y: 220 },
      { x: 375, y: 220 },
    ]);
    expect(steps.every(({ meta }) => meta.origin === 'derived')).toBe(true);
  });

  it('is asked again when an obstacle comes meanwhile', async () => {
    const router = new Counting();
    const { flow, points } = await open(Plain, { router });
    router.hold = true;
    flow.runtime.nodes.updateNode('o', { position: { x: 20, y: 200 } });
    flow.runtime.nodes.updateNode('o', { position: { x: 0, y: 200 } });
    await answered(flow, router);
    expect(points()).toEqual(around);
    flow.runtime.nodes.updateNode('o', { position: { x: 400, y: 200 } });
    await answered(flow, router);
    expect(points()).toEqual([]);
  });

  it('is let go with the flow, and its answer is not written any more', async () => {
    const router = new Counting();
    const { flow, page, fixture } = await open(Switched, { router });
    router.hold = true;
    flow.runtime.nodes.updateNode('o', { position: { x: 0, y: 200 } });
    page.on.set(false);
    await fixture.whenStable();
    expect(router.release).toHaveBeenCalledTimes(1);
    router.letGo();
    await fixture.whenStable();
    expect(page.edges()[0]?.pathOptions?.points).toEqual([]);
  });
});

describe('on the server', () => {
  const handles = [
    { type: 'source', position: 'bottom', x: 75, y: 40 },
    { type: 'target', position: 'top', x: 75, y: 0 },
  ] as Node['handles'];
  const sized = (id: string, x: number, y: number) =>
    node(id, x, y, { width: 150, height: 40, handles: handles ?? [] });

  async function render(router: EdgeRouter): Promise<string> {
    // The renderer has classes of its own for the DOM, and puts them into the global scope of the test.
    const BrowserNode = globalThis.Node;
    @Component({
      selector: 'app-served',
      imports: [Wireloom],
      providers: [provideWireloom(withEdgeRouting({ routed: router }))],
      template: `<wire-loom ${bound} [width]="800" [height]="600" />`,
    })
    class Served extends Page {
      override readonly nodes = signal([sized('a', 0, 0), sized('b', 0, 400), sized('o', 0, 200)]);
    }
    try {
      return await renderApplication(
        (context: BootstrapContext) =>
          bootstrapApplication(
            Served,
            { providers: [provideServerRendering(), { provide: APP_ID, useValue: 's' }] },
            context,
          ),
        { document: '<html><head></head><body><app-served></app-served></body></html>', url: '/' },
      );
    } finally {
      globalThis.Node = BrowserNode;
    }
  }

  it('renders the way around a node', async () => {
    expect(await render(orthogonalRouter())).toContain('Q75.5,180');
  });

  it('starts no worker, and renders the simple shape', async () => {
    const create = vi.fn();
    const html = await render(workerRouter(create));
    expect(create).not.toHaveBeenCalled();
    expect(html).toContain('M75.5,41L75.5,400');
  });
});
