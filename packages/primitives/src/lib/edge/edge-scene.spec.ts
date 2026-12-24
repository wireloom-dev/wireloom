import { Component, computed, inject, signal } from '@angular/core';
import { ConnectionMode, edgePaths, getPathCurves, type Edge, type Node } from '@wireloom/kernel';
import {
  EdgeLayer,
  EdgesState,
  FlowTransactions,
  NodesState,
  SpatialService,
  ViewportState,
  edgeFlags,
  type EdgeRenderer,
  type EdgeScene,
  type LiveTransaction,
} from '../contracts';
import { WlFlow } from '../flow';
import { FlowProvider } from '../scope/flow-provider';
import { FakeViewportState, render, testNode } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import { WlEdgeLayer, provideEdgeLayer } from './index';

/** The same numbers for the same seed. */
function random(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (count: number) => Math.floor(next() * count);
  return { below, one: <T>(items: readonly T[]): T => items[below(items.length)] as T };
}

/** Takes edges without a `zIndex`, and below a zoom of a half only the ones of the default type. */
class TestLayer extends EdgeLayer {
  readonly scenes: EdgeScene[] = [];
  readonly zoom = signal(1);
  updates: number[][] = [];
  throwsIn: 'update' | undefined;

  override draws({ zIndex, type }: Edge): boolean {
    return zIndex === undefined && (this.zoom() >= 0.5 || type === undefined);
  }
  override create(): EdgeRenderer {
    const place = this.scenes.length;
    return {
      setScene: (scene) => (this.scenes[place] = scene),
      update: (edges) => {
        if (this.throwsIn === 'update') throw new Error('lost');
        this.updates.push([...edges]);
      },
      draw: () => undefined,
      destroy: () => undefined,
    };
  }
}

let state: {
  edges: EdgesState;
  nodes: NodesState;
  spatial: SpatialService;
  transactions: FlowTransactions;
  drawn: () => ReadonlySet<string>;
};

@Component({ selector: 'svg[appLayer]', hostDirectives: [WlEdgeLayer], template: '' })
class Layer {
  constructor() {
    const layer = inject(WlEdgeLayer);
    const spatial = inject(SpatialService);
    // As the kit: a new list after every change.
    layer.offer(computed(() => [...spatial.visibleEdgeIds()]));
    state = {
      edges: inject(EdgesState),
      nodes: inject(NodesState),
      spatial,
      transactions: inject(FlowTransactions),
      drawn: layer.drawn,
    };
  }
}

@Component({
  selector: 'app-page',
  imports: [FlowProvider, Layer, WlFlow],
  template: `
    <wl-flow-provider>
      <div wlFlow [connectionMode]="mode()" [onlyRenderVisibleElements]="culls()" [nodeOrigin]="origin()">
        <svg appLayer></svg>
        @if (second()) {
          <svg appLayer></svg>
        }
      </div>
    </wl-flow-provider>
  `,
})
class Page {
  readonly mode = signal<ConnectionMode>(ConnectionMode.Loose);
  readonly culls = signal(false);
  readonly origin = signal<[number, number]>([0, 0]);
  readonly second = signal(false);
}

/** Every number of a scene that is made from the state as it is, without the writer. */
function expected(layer: TestLayer) {
  const { edges, spatial } = state;
  const drawn = spatial.visibleEdgeIds().flatMap((id) => {
    const edge = edges.edge(id);
    return edge && layer.draws(edge) ? [edge] : [];
  });
  const lines = drawn.map((edge) => {
    const ends = edges.endpoints(edge.id);
    const path = edgePaths[(edge.type ?? 'default') as 'default'];
    return ends ? [...getPathCurves(path({ ...edge.pathOptions, ...ends })[0])] : [];
  });
  const first = [0];
  for (const line of lines) first.push((first.at(-1) ?? 0) + line.length / 8);
  return {
    edges: drawn,
    curves: [...new Float32Array(lines.flat())],
    first,
    flags: drawn.map(
      ({ id, hidden, selected }) =>
        (selected ? edgeFlags.selected : 0) | (hidden || !edges.endpoints(id) ? edgeFlags.hidden : 0),
    ),
    interaction: drawn.map(({ interactionWidth = 20 }) => interactionWidth),
  };
}
const plain = (scene: EdgeScene | undefined) =>
  scene && {
    edges: scene.edges,
    curves: [...scene.curves],
    first: [...scene.first],
    flags: [...scene.flags],
    interaction: [...scene.interaction],
  };

const handles = (y: number): NonNullable<Node['handles']> => [
  { type: 'target', position: 'top', x: 49, y: 0, width: 2, height: 2 },
  { type: 'source', position: 'bottom', x: 49, y, width: 2, height: 2 },
  { id: 'side', type: 'source', position: 'right', x: 98, y: 10, width: 2, height: 2 },
];
const firstNodes = () =>
  Array.from({ length: 14 }, (_, index) =>
    testNode(`n${String(index)}`, (index % 4) * 220, Math.floor(index / 4) * 150, {
      handles: handles(38),
      ...(index === 13 && { parentId: 'n12' }),
    }),
  );
const firstEdges = () =>
  Array.from({ length: 20 }, (_, index): Edge => ({
    id: `e${String(index)}`,
    source: `n${String(index % 14)}`,
    target: `n${String((index * 5 + 3) % 14)}`,
    ...(index % 3 === 0 && { type: 'smoothstep' }),
    ...(index % 7 === 0 && { zIndex: 1 }),
  }));

const ownEdge: Edge = { id: 'own-edge', source: 'own', target: 'n2' };

async function open() {
  const layer = new TestLayer();
  const page = await render(Page, [
    provideEdgeLayer(() => layer),
    { provide: FLOW_OVERRIDES, useValue: [{ provide: ViewportState, useClass: FakeViewportState }] },
  ]);
  const nodes = signal<readonly Node[]>(firstNodes());
  const edges = signal<readonly Edge[]>(firstEdges());
  const nothing = signal(undefined);
  state.nodes
    .connectArray({
      value: nodes,
      initial: nothing,
      write: (next) => {
        nodes.set(next);
      },
    })
    .sync();
  state.edges
    .connectArray({
      value: edges,
      initial: nothing,
      write: (next) => {
        edges.set(next);
      },
    })
    .sync();
  // What a template defines, whose writes the states do not see.
  const own = { node: signal(testNode('own', 700, 300, { handles: handles(38) })), edge: signal<Edge>(ownEdge) };
  state.nodes.attach({
    read: own.node,
    write: (next) => {
      own.node.set(next);
    },
  });
  const attachEdge = () =>
    state.edges.attach({
      read: own.edge,
      write: (next) => {
        own.edge.set(next);
      },
    });
  let detachEdge: (() => void) | undefined = attachEdge();
  const toggleEdge = () => {
    if (detachEdge) detachEdge();
    detachEdge = detachEdge ? undefined : attachEdge();
  };
  await page.fixture.whenStable();
  return { ...page, layer, nodes, edges, own, toggleEdge };
}
type Opened = Awaited<ReturnType<typeof open>>;

/** What can happen to a flow, each with chance in it. */
const steps: Readonly<Record<string, (page: Opened, chance: ReturnType<typeof random>, count: number) => void>> = {
  move: (_, { one, below }) => {
    state.nodes.updateNode(one(state.nodes.ids()), { position: { x: below(900), y: below(600) } });
  },
  'move several': (_, { one, below }) => {
    state.transactions.transact(() => {
      for (let left = 3; left > 0; left--) {
        state.nodes.updateNode(one(state.nodes.ids()), { position: { x: below(900), y: below(600) } });
      }
    });
  },
  resize: (_, { one, below }) => {
    state.nodes.updateNode(one(state.nodes.ids()), { width: 50 + below(200) });
  },
  'other handles': (_, { one, below }) => {
    state.nodes.updateNode(one(state.nodes.ids()), { handles: handles(below(60)) });
  },
  'a measurement': (_, { one, below }) => {
    const id = one(state.nodes.ids());
    const source = { id: null, nodeId: id, type: 'source', position: 'bottom', x: below(90), y: 38, width: 2 } as const;
    state.nodes.setMeasurements([
      {
        id,
        dimensions: { width: 100, height: 40 + below(40) },
        handles: { source: [{ ...source, height: 2 }], target: [] },
      },
    ]);
  },
  'hide a node': (_, { one }) => {
    state.nodes.updateNode(one(state.nodes.ids()), ({ hidden = false }) => ({ hidden: !hidden }));
  },
  'another parent': (_, { one }) => {
    const [id, parentId] = [one(state.nodes.ids()), one(state.nodes.ids())];
    const isBelow = state.nodes.node(parentId)?.parentId !== undefined || state.nodes.children(id).length > 0;
    state.nodes.changeParent(id, id === parentId || isBelow ? null : parentId);
  },
  'remove a node': (_, { one }) => {
    if (state.nodes.ids().length < 6) return;
    const id = one(state.nodes.ids());
    if (state.nodes.children(id).length === 0) state.nodes.setNodes((all) => all.filter((node) => node.id !== id));
  },
  'add a node': (_, { below }, count) => {
    state.nodes.addNodes(testNode(`n${String(20 + count)}`, below(900), below(600), { handles: handles(38) }));
  },
  reconnect: (_, { one }) => {
    state.edges.updateEdge(one(state.edges.ids()), {
      source: one(state.nodes.ids()),
      sourceHandle: one([null, 'side', 'none']),
    });
  },
  'add an edge': (_, { one }, count) => {
    const [source, target] = [one(state.nodes.ids()), one([...state.nodes.ids(), `n${String(21 + count)}`])];
    state.edges.addEdges({ id: `x${String(count)}`, source, target });
  },
  'remove an edge': (_, { one }) => {
    const id = one(state.edges.ids());
    if (state.edges.ids().length > 5) state.edges.setEdges((all) => all.filter((edge) => edge.id !== id));
  },
  'add one and remove one': (_, { one }, count) => {
    const id = one(state.edges.ids());
    const edge = { id: `y${String(count)}`, source: one(state.nodes.ids()), target: one(state.nodes.ids()) };
    state.edges.setEdges((all) => all.map((other) => (other.id === id ? edge : other)));
  },
  reorder: (_, { below }) => {
    const at = below(state.edges.ids().length);
    state.edges.setEdges((all) => [...all.slice(at), ...all.slice(0, at)]);
  },
  select: (_, { one }) => {
    state.edges.updateEdge(one(state.edges.ids()), ({ selected = false }) => ({ selected: !selected }));
  },
  'select all': (_, { below }) => {
    const selected = below(2) === 0;
    state.edges.setEdges((all) => all.map((edge) => ({ ...edge, selected })));
  },
  'hide an edge': (_, { one }) => {
    state.edges.updateEdge(one(state.edges.ids()), ({ hidden = false }) => ({ hidden: !hidden }));
  },
  'another type': (_, { one }) => {
    state.edges.updateEdge(one(state.edges.ids()), { type: one(['default', 'straight', 'step', 'smoothstep']) });
  },
  'other options': (_, { one, below }) => {
    state.edges.updateEdge(one(state.edges.ids()), {
      pathOptions: { offset: below(60), borderRadius: below(20), curvature: below(10) / 10 },
      interactionWidth: below(40),
    });
  },
  'to the layer or away': (_, { one }) => {
    state.edges.updateEdge(
      one(state.edges.ids()),
      ({ id, source, target, zIndex }) => ({ id, source, target, ...(zIndex === undefined && { zIndex: 2 }) }),
      { replace: true },
    );
  },
  'another level of detail': ({ layer }, { one }) => {
    layer.zoom.set(one([0.2, 1]));
  },
  'only what is visible': ({ component }, { below }) => {
    component.culls.set(below(2) === 0);
  },
  'another option of the flow': ({ component }, { one }) => {
    component.mode.set(one([ConnectionMode.Loose, ConnectionMode.Strict]));
    component.origin.set(
      one([
        [0, 0],
        [0.5, 0.5],
      ]),
    );
  },
  'an array of the application': ({ nodes, edges }, { below, one }) => {
    const moved = one(nodes()).id;
    nodes.update((all) =>
      all.map((node) => (node.id === moved ? { ...node, position: { x: below(900), y: 5 } } : node)),
    );
    if (below(2) === 0) edges.update((all) => all.map((edge) => ({ ...edge })));
  },
  'an array the application has built again': ({ nodes, edges }) => {
    nodes.update((all) => structuredClone(all));
    edges.update((all) => structuredClone(all));
  },
  'a node of a template': ({ own }, { below }) => {
    own.node.update((node) => ({ ...node, position: { x: below(900), y: below(600) }, hidden: below(4) === 0 }));
  },
  'an edge of a template': ({ own, toggleEdge }, { below, one }) => {
    if (below(3) === 0) toggleEdge();
    else own.edge.update((edge) => ({ ...edge, target: one(state.nodes.ids()), selected: below(2) === 0 }));
  },
  'a question to the index': (_, { below }) => {
    // It has a log of its own, and takes nothing away from the layer.
    state.spatial.edgesAt({ x: below(900), y: below(600) }, 10);
  },
  'a second layer': ({ component }) => {
    component.second.update((shown) => !shown);
  },
};

beforeEach(() => {
  vi.spyOn(console, 'warn').mockReturnValue();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the scene after any changes', () => {
  it.each(Array.from({ length: 12 }, (_, seed) => seed))('is the one of a new start (series %i)', async (seed) => {
    const page = await open();
    const chance = random(seed + 1);
    const names = Object.keys(steps);
    const log: string[] = [];
    let drag: { readonly id: string; readonly live: LiveTransaction } | undefined;
    for (let count = 0; count < 120; count++) {
      if (chance.below(12) === 0) {
        drag?.live[chance.one(['commit', 'rollback'] as const)]();
        drag = drag
          ? undefined
          : { id: chance.one(state.nodes.ids()), live: state.transactions.begin({ gesture: 'node-drag' }) };
      }
      drag?.live.update({
        nodeChanges: [{ type: 'position', id: drag.id, dragging: true, position: { x: chance.below(900), y: 50 } }],
      });
      // One or several before the next render.
      for (let left = 1 + chance.below(2); left > 0; left--) {
        const name = chance.one(names);
        log.push(name);
        steps[name]?.(page, chance, count * 2 + left);
      }
      await page.fixture.whenStable();
      const after = expected(page.layer);
      const scenes = page.component.second()
        ? [page.layer.scenes[0], page.layer.scenes.at(-1)]
        : [page.layer.scenes[0]];
      for (const scene of scenes) expect(plain(scene), log.slice(-4).join(', ')).toEqual(after);
      expect([...state.drawn()].sort()).toEqual(after.edges.map(({ id }) => id).sort());
    }
  });
});

describe('the work for a change', () => {
  /** Counts who is asked for what from now on. */
  const watch = (layer: TestLayer) => ({
    ends: vi.spyOn(state.edges, 'endpoints'),
    draws: vi.spyOn(layer, 'draws'),
    curves: vi.spyOn(edgePaths, 'default'),
    updates: (layer.updates = []),
  });
  const big = async () => {
    const page = await open();
    const nodes = Array.from({ length: 2000 }, (_, index) => testNode(`n${String(index)}`, index * 10, 0));
    page.nodes.set(nodes);
    page.edges.set(
      nodes
        .slice(1)
        .map(({ id }, index): Edge => ({ id: `e${String(index)}`, source: `n${String(index)}`, target: id })),
    );
    await page.fixture.whenStable();
    return page;
  };

  it('of a node is the one for its edges, however many others there are', async () => {
    const { fixture, layer } = await big();
    const [scene] = layer.scenes;
    const { ends, draws, curves, updates } = watch(layer);
    const drag = state.transactions.begin({ gesture: 'node-drag' });
    for (const x of [5, 6, 7]) {
      drag.update({ nodeChanges: [{ type: 'position', id: 'n1000', dragging: true, position: { x, y: 9 } }] });
      await fixture.whenStable();
    }
    drag.commit();
    await fixture.whenStable();
    expect(updates).toEqual([
      [999, 1000],
      [999, 1000],
      [999, 1000],
    ]);
    expect([ends.mock.calls.length, curves.mock.calls.length, draws.mock.calls.length]).toEqual([6, 6, 0]);
    expect(layer.scenes[0]).toBe(scene);
  });

  it('of the selection makes no line again', async () => {
    const { fixture, layer } = await big();
    const { ends, curves, updates } = watch(layer);
    state.edges.setEdges((all) => all.map((edge) => ({ ...edge, selected: true })));
    await fixture.whenStable();
    expect(updates.map(({ length }) => length)).toEqual([2000]);
    expect(layer.scenes[0]?.flags[7]).toBe(edgeFlags.selected);
    expect([ends.mock.calls.length, curves.mock.calls.length]).toEqual([0, 0]);
  });

  it('of an edge that comes or goes is the one for its line', async () => {
    const { fixture, layer } = await big();
    const { curves } = watch(layer);
    state.edges.setEdges((all) => [{ id: 'new', source: 'n5', target: 'n9' }, ...all.slice(3)]);
    await fixture.whenStable();
    expect(layer.scenes[0]?.first).toHaveLength(2000 - 3 + 2);
    expect(curves).toHaveBeenCalledTimes(1);
  });
});

describe('a layer that throws', () => {
  it('while some edges are written goes for good, and every edge is SVG', async () => {
    const { fixture, host, layer } = await open();
    layer.throwsIn = 'update';
    state.nodes.updateNode('n2', { position: { x: 333, y: 0 } });
    await fixture.whenStable();
    expect(state.drawn().size).toBe(0);
    expect(host.querySelector('canvas')).toBeNull();
    expect(vi.mocked(console.warn).mock.calls.flat().join()).toMatch(/edge layer failed.*lost/);
    layer.throwsIn = undefined;
    state.nodes.updateNode('n2', { position: { x: 0, y: 0 } });
    await fixture.whenStable();
    expect(layer.scenes).toHaveLength(1);
    expect(state.drawn().size).toBe(0);
  });
});
