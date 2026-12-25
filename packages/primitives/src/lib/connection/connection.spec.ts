// Connecting without a browser: the sample driver, a clock moved by hand and the real states.
import { InjectionToken, inject, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GridIndex, type Connection, type Edge, type SpatialIndex } from '@wireloom/kernel';
import { provideWireloom, withGuards, withIdFactory } from '../config';
import { Keymap, SpatialService } from '../contracts';
import { gridNodes, paneTarget, targetOf } from '../testing-internal';
import { SPATIAL_INDEX_FACTORY } from '../tokens';
import { at, createConnectFlow, onHandle, source, target, three } from './connect-harness.test-d';
import { injectConnection } from './index';

type Flow = ReturnType<typeof createConnectFlow>;

const a = source(0, 0);
const b = target(200, 200);
const ab: Connection = { source: 'a', sourceHandle: null, target: 'b', targetHandle: null };

/** Drags from the source handle of `a` onto the target handle of `b`. */
function connect({ driver }: Flow, end = onHandle('b', 'target')): void {
  driver.down(a, onHandle('a', 'source'));
  driver.move(at(a.x + 30, a.y + 30), paneTarget);
  driver.move(b, end);
  driver.up();
}

describe('dragging from a handle', () => {
  it('to another one adds one edge, in one transaction, and then says so', () => {
    const flow = createConnectFlow();
    flow.events.on('connect', () => {
      expect(flow.connected()).toEqual(['a>b']);
    });
    connect(flow);
    expect(flow.own.edges()).toEqual([{ id: 'xy-edge__a-b', source: 'a', target: 'b' }]);
    expect(flow.committed).toHaveLength(1);
    expect(flow.committed[0]?.meta).toMatchObject({ origin: 'user', label: 'connect' });
    expect(flow.last('connect')).toEqual(ab);
    expect(flow.names()).toEqual(['connectStart', 'connect', 'connectEnd']);
    expect(flow.state.connection().inProgress).toBe(false);
  });

  it('gives the same source and target from either end', () => {
    const flow = createConnectFlow();
    flow.driver.down(b, onHandle('b', 'target'));
    flow.driver.move(a, onHandle('a', 'source'));
    flow.driver.up();
    expect(flow.last('connect')).toEqual(ab);
    expect(flow.connected()).toEqual(['a>b']);
  });

  it('begins after the threshold of 1 pixel, and at the press with 0', () => {
    const flow = createConnectFlow();
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(at(a.x + 1, a.y));
    expect(flow.names()).toEqual([]);
    flow.driver.move(at(a.x + 2, a.y));
    expect(flow.names()).toEqual(['connectStart']);
    flow.driver.up();
    const eager = createConnectFlow({ options: { connectionDragThreshold: 0 } });
    eager.driver.down(a, onHandle('a', 'source'));
    expect(eager.names()).toEqual(['connectStart']);
  });

  it('adds nothing when it ends elsewhere, and says where it ended', () => {
    const flow = createConnectFlow();
    const clicks: string[] = [];
    flow.pipeline.onTarget('pane', 'click', ({ type }) => clicks.push(type));
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(at(600, 500), paneTarget);
    flow.driver.up();
    expect(flow.connected()).toEqual([]);
    expect(flow.last('connectStart')).toMatchObject({ nodeId: 'a', handleId: null, handleType: 'source' });
    expect(flow.last('connectEnd')).toMatchObject({
      event: expect.any(MouseEvent) as unknown,
      connectionState: { isValid: null, to: at(600, 500), toNode: null, toHandle: null, fromNode: { id: 'a' } },
    });
    expect(clicks).toEqual([]);
  });

  it('is not ended by another finger', () => {
    const flow = createConnectFlow();
    const touch = { pointerType: 'touch' } as const;
    flow.driver.down(a, onHandle('a', 'source'), touch);
    flow.driver.move(at(100, 100), paneTarget, touch);
    flow.driver.down(at(500, 400), paneTarget, { ...touch, pointerId: 2, isPrimary: false });
    flow.driver.move(at(550, 420), paneTarget, { ...touch, pointerId: 2, isPrimary: false });
    flow.driver.up(paneTarget, { ...touch, pointerId: 2, isPrimary: false });
    expect(flow.names()).toEqual(['connectStart']);
    flow.driver.move(b, onHandle('b', 'target'), touch);
    flow.driver.up(undefined, touch);
    expect(flow.connected()).toEqual(['a>b']);
  });

  it('adds no second edge between the same handles, but says that they were connected', () => {
    const flow = createConnectFlow({ edges: [{ id: 'own', source: 'a', target: 'b' }] });
    connect(flow);
    expect(flow.own.edges().map(({ id }) => id)).toEqual(['own']);
    expect(flow.names()).toEqual(['connectStart', 'connect', 'connectEnd']);
  });

  it('ends when the pointer is taken away or the flow goes', () => {
    const flow = createConnectFlow();
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(b, onHandle('b', 'target'));
    flow.driver.cancel();
    expect(flow.names()).toEqual(['connectStart', 'connectEnd']);
    expect([flow.connected(), flow.state.connection().inProgress]).toEqual([[], false]);
  });
});

describe('what may be connected', () => {
  it.each([
    ['source', 'source', 'strict', false],
    ['source', 'source', 'loose', true],
    ['source', 'target', 'strict', true],
  ] as const)('from %s to %s in %s mode: %s', (from, to, connectionMode, valid) => {
    const flow = createConnectFlow({ options: { connectionMode } });
    const end = to === 'source' ? source(200, 200) : b;
    flow.driver.down(a, onHandle('a', from));
    flow.driver.move(end, onHandle('b', to));
    expect(flow.state.connection().isValid).toBe(valid);
    flow.driver.up();
    expect(flow.connected()).toEqual(valid ? ['a>b'] : []);
  });

  it.each([{ connectable: () => false }, { connectableStart: () => false }])(
    'a handle that starts nothing starts nothing',
    (fields) => {
      const flow = createConnectFlow({ handles: { 'a.source': fields } });
      connect(flow);
      flow.click('a', 'source');
      expect([flow.names(), flow.state.clickStart()]).toEqual([[], null]);
    },
  );

  it.each([{ connectable: () => false }, { connectableEnd: () => false }])(
    'a handle that ends nothing is no target',
    (fields) => {
      const flow = createConnectFlow({ handles: { 'b.target': fields } });
      flow.driver.down(a, onHandle('a', 'source'));
      flow.driver.move(b, onHandle('b', 'target'));
      expect(flow.state.connection().isValid).not.toBe(true);
      expect(flow.state.connection().to).toEqual(b);
      flow.driver.up();
      expect(flow.connected()).toEqual([]);
    },
  );

  it('asks the handle and the guards of the flow, for every candidate and in its injection context', () => {
    const FORBIDDEN = new InjectionToken('forbidden', { factory: () => 'c' });
    const asked: Connection[] = [];
    const handle: string[] = [];
    const flow = createConnectFlow({
      options: {
        isValidConnection: (connection: Edge | Connection) => {
          asked.push({ ...ab, ...connection });
          return connection.target !== inject(FORBIDDEN);
        },
      },
      handles: {
        'a.source': {
          isValidConnection:
            () =>
            ({ target }) =>
              handle.push(target) > 0,
        },
      },
    });
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(target(400, 0), onHandle('c', 'target'));
    expect(flow.state.connection()).toMatchObject({ isValid: false, to: target(400, 0), toHandle: { nodeId: 'c' } });
    flow.driver.move(b, onHandle('b', 'target'));
    expect(flow.state.connection().isValid).toBe(true);
    expect(asked.map(({ target }) => target)).toEqual(['c', 'b']);
    expect(handle).toEqual(['c', 'b']);
  });

  it('is refused by the check of the handle alone', () => {
    const refuse = { isValidConnection: () => () => false };
    const flow = createConnectFlow({ handles: { 'a.source': refuse } });
    connect(flow);
    expect(flow.connected()).toEqual([]);
    flow.click('b', 'target');
    flow.click('a', 'source');
    expect(flow.connected()).toEqual([]);
  });
});

describe('the closest handle', () => {
  it('is found within the radius in flow units, and holds the line only when it is valid', () => {
    const flow = createConnectFlow({
      options: { isValidConnection: ({ target }: Edge | Connection) => target !== 'c' },
    });
    void flow.viewport.setViewport({ x: 0, y: 0, zoom: 2 });
    const near = (x: number, y: number) => {
      const sample = { client: at(x * 2, y * 2), container: at(x * 2, y * 2), flow: at(x, y) };
      flow.driver.move(sample.client, paneTarget, sample);
      return flow.state.connection();
    };
    flow.driver.down(at(a.x * 2, a.y * 2), onHandle('a', 'source'));
    expect(near(b.x + 22, b.y)).toMatchObject({ isValid: null, to: at(b.x + 22, b.y), toHandle: null });
    expect(near(b.x + 15, b.y)).toMatchObject({ isValid: true, to: b, toHandle: { nodeId: 'b' } });
    const c = target(400, 0);
    expect(near(c.x + 15, c.y)).toMatchObject({ isValid: false, to: at(c.x + 15, c.y), toHandle: { nodeId: 'c' } });
  });

  it('is found without looking at the nodes elsewhere, among ten thousand', () => {
    let visited: string[] = [];
    const factory = <Value>(): SpatialIndex<Value> => {
      const index = new GridIndex<Value>();
      const search = index.search.bind(index);
      return Object.assign(index, {
        search: (...args: Parameters<typeof search>) => {
          const found = search(...args);
          visited.push(...found.map(({ id }) => id));
          return found;
        },
      });
    };
    const flow = createConnectFlow({
      nodes: gridNodes(10_000),
      providers: [{ provide: SPATIAL_INDEX_FACTORY, useValue: factory }],
    });
    flow.injector.get(SpatialService);
    flow.driver.down(source(0, 0), onHandle('n0', 'source'));
    flow.driver.move(at(5, 60), paneTarget);
    visited = [];
    const end = target(300, 300);
    flow.driver.move(at(end.x + 5, end.y), paneTarget);
    expect(flow.state.connection().toHandle).toMatchObject({ nodeId: 'n32', type: 'target' });
    expect(visited).toContain('n32');
    // As upstream, the search looks 250 further than the radius of 20. A node is 100 by 40.
    const far = visited.filter((id) => {
      const { x = 0, y = 0 } = flow.own.nodes().find((node) => node.id === id)?.position ?? {};
      return x > end.x + 275 || x + 100 < end.x - 265 || y > end.y + 270 || y + 40 < end.y - 270;
    });
    expect(far).toEqual([]);
    expect(visited.length).toBeLessThanOrEqual(30);
  });
});

describe('two clicks', () => {
  it('connect two handles', () => {
    const flow = createConnectFlow();
    flow.click('a', 'source');
    expect(flow.state.clickStart()).toEqual({ nodeId: 'a', handleId: null, type: 'source' });
    expect(flow.last('clickConnectStart')).toMatchObject({ nodeId: 'a', handleId: null, handleType: 'source' });
    flow.click('b', 'target');
    expect(flow.names()).toEqual(['clickConnectStart', 'connect', 'clickConnectEnd']);
    expect([flow.connected(), flow.state.clickStart()]).toEqual([['a>b'], null]);
  });

  it('work when the press begins a connection, which every click then starts and ends first', () => {
    const flow = createConnectFlow({ options: { connectionDragThreshold: 0 } });
    const clicks: string[] = [];
    flow.pipeline.onTarget('handle', 'click', ({ type }) => clicks.push(type));
    flow.click('a', 'source');
    expect(flow.names()).toEqual(['connectStart', 'connectEnd', 'clickConnectStart']);
    expect(flow.state.clickStart()?.nodeId).toBe('a');
    flow.click('b', 'target');
    expect(flow.names()).toEqual(['connectStart', 'connectEnd', 'connect', 'clickConnectEnd']);
    expect([flow.connected(), flow.state.clickStart()]).toEqual([['a>b'], null]);
    expect(clicks).toEqual(['click', 'click']);

    // A drag to another handle is no click, and neither is one that is cancelled.
    flow.driver.down(at(0, 0), onHandle('a', 'source'));
    flow.driver.move(source(200, 200), onHandle('b', 'source'));
    flow.driver.up();
    flow.driver.down(at(0, 0), onHandle('a', 'source'));
    flow.driver.cancel();
    expect(flow.names().filter((name) => name.startsWith('click'))).toEqual([]);

    const off = createConnectFlow({ options: { connectionDragThreshold: 0, connectOnClick: false } });
    off.click('a', 'source');
    expect(off.names()).toEqual(['connectStart', 'connectEnd']);
  });

  it('are not begun by a drag that comes back to its handle, although the browser makes a click of it', () => {
    const flow = createConnectFlow();
    flow.driver.down(at(0, 0), onHandle('a', 'source'));
    flow.driver.move(at(100, 0), paneTarget);
    flow.driver.move(at(1, 0), onHandle('a', 'source'));
    flow.driver.up();
    expect(flow.names()).toEqual(['connectStart', 'connectEnd']);
  });

  it('begin at a handle that is no end, and a second click there gives them up', () => {
    const flow = createConnectFlow({ handles: { 'a.source': { connectableEnd: () => false } } });
    for (let click = 0; click < 3; click++) flow.click('a', 'source');
    expect(flow.names()).toEqual(['clickConnectStart', 'clickConnectEnd', 'clickConnectStart']);
    expect(flow.connected()).toEqual([]);
  });

  it('are given up by a click on the pane, and not by one on a node, on a panel or by a pan', () => {
    const flow = createConnectFlow();
    const click = (target = paneTarget): void => {
      flow.driver.down(at(300, 500), target);
      flow.driver.up();
    };
    flow.click('a', 'source');
    click(targetOf({ kind: 'node', id: 'c' }));
    click(targetOf({ kind: 'panel' }));
    flow.driver.drag(at(300, 500), at(350, 500));
    expect(flow.names()).toEqual(['clickConnectStart']);
    expect(flow.state.clickStart()).not.toBeNull();
    click();
    expect(flow.last('clickConnectEnd')).toMatchObject({ event: expect.any(MouseEvent) as unknown });
    expect([flow.names(), flow.state.clickStart()]).toEqual([['clickConnectEnd'], null]);
    // The next click on a handle is a first one again.
    flow.click('b', 'target');
    expect([flow.names(), flow.connected()]).toEqual([['clickConnectStart'], []]);
  });

  it('go on when a connection is dragged between them', () => {
    const flow = createConnectFlow();
    flow.click('a', 'source');
    flow.driver.down(source(400, 0), onHandle('c', 'source'));
    flow.driver.move(b, onHandle('b', 'target'));
    const other = { pointerId: 2, isPrimary: false };
    flow.driver.down(at(0, 0), onHandle('b', 'target'), other);
    flow.driver.up(undefined, other);
    expect([flow.connected(), flow.state.clickStart()?.nodeId]).toEqual([[], 'a']);
    flow.driver.up();
    expect([flow.connected(), flow.state.clickStart()?.nodeId]).toEqual([['c>b'], 'a']);
    flow.click('b', 'target');
    expect(flow.connected()).toEqual(['c>b', 'a>b']);
  });

  it('do nothing with connectOnClick off, with another button, or away from the pressed handle', () => {
    const off = createConnectFlow({ options: { connectOnClick: false } });
    off.click('a', 'source');
    const flow = createConnectFlow({ options: { connectionDragThreshold: 50 } });
    flow.driver.down(a, onHandle('a', 'source'), { button: 2 });
    flow.driver.up(undefined, { button: 2 });
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(at(a.x + 30, a.y), paneTarget);
    flow.driver.up();
    expect([off.names(), flow.names()]).toEqual([[], []]);
  });
});

describe('the auto-pan', () => {
  /** At the right side of the pane, away from every handle. */
  const edge = at(795, 500);
  const frame = ({ clock }: Flow): void => {
    clock.tick();
    TestBed.tick();
  };

  it('moves the viewport at autoPanSpeed, and the line stays at the pointer', () => {
    const flow = createConnectFlow({ options: { autoPanSpeed: 20 } });
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(edge, paneTarget);
    frame(flow);
    const { x } = flow.viewport.viewport();
    expect(x).toBeLessThan(0);
    expect(x).toBeGreaterThanOrEqual(-20);
    expect(flow.state.connection()).toMatchObject({ to: at(edge.x - x, edge.y), pointer: edge });
    frame(flow);
    expect(flow.viewport.viewport().x).toBeCloseTo(2 * x);
  });

  it.each<[string, (flow: Flow) => unknown]>([
    [
      'is released',
      ({ driver }) => {
        driver.up();
      },
    ],
    [
      'is taken away',
      ({ driver }) => {
        driver.cancel();
      },
    ],
    ['is cancelled', ({ commands }) => commands.execute('connection.cancel')],
  ])('stops when the connection %s', (_, end) => {
    const flow = createConnectFlow();
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(edge, paneTarget);
    frame(flow);
    void end(flow);
    const viewport = flow.viewport.viewport();
    frame(flow);
    expect([flow.viewport.viewport(), flow.clock.scheduled]).toEqual([viewport, 0]);
  });

  it('makes up for frames that wait when the pointer comes up', () => {
    const flow = createConnectFlow();
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(edge, paneTarget);
    flow.clock.tick();
    flow.clock.tick();
    expect(flow.viewport.viewport().x).toBe(0);
    flow.driver.up();
    expect(flow.viewport.viewport().x).toBeLessThan(0);
  });

  it('is off with autoPanOnConnect off, and stops away from the side', () => {
    const off = createConnectFlow({ options: { autoPanOnConnect: false } });
    off.driver.down(a, onHandle('a', 'source'));
    off.driver.move(edge, paneTarget);
    frame(off);
    expect(off.viewport.viewport().x).toBe(0);
    const flow = createConnectFlow();
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(edge, paneTarget);
    flow.driver.move(at(400, 400));
    frame(flow);
    expect(flow.viewport.viewport().x).toBe(0);
  });

  it('is not needed: whatever moves the viewport, the line stays at the pointer', () => {
    const flow = createConnectFlow();
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(at(300, 400), paneTarget);
    flow.viewport.panBy(at(-30, 10));
    TestBed.tick();
    expect(flow.state.connection().to).toEqual(at(330, 390));
  });
});

describe('beforeConnect', () => {
  it.each<[string, Edge | Connection | null, string[]]>([
    ['the edge to add', { id: 'mine', source: 'a', target: 'b', label: 'made' }, ['mine']],
    ['another connection', { ...ab, target: 'c' }, ['xy-edge__a-c']],
    ['nothing', null, []],
  ])('gives %s', (_, answer, ids) => {
    const flow = createConnectFlow({ options: { beforeConnect: () => answer } });
    connect(flow);
    expect(flow.own.edges().map(({ id }) => id)).toEqual(ids);
    expect(flow.names()).toEqual(['connectStart', ...(answer ? ['connect'] : []), 'connectEnd']);
  });

  it('may take its time, and nothing changes until then', async () => {
    let answer: (edge: Connection) => void = () => undefined;
    const flow = createConnectFlow({
      options: { beforeConnect: () => new Promise<Connection>((resolve) => (answer = resolve)) },
    });
    connect(flow);
    expect([flow.connected(), flow.names()]).toEqual([[], ['connectStart', 'connectEnd']]);
    answer(ab);
    await vi.waitFor(() => {
      expect([flow.connected(), flow.names()]).toEqual([['a>b'], ['connect']]);
    });
    expect(flow.committed).toHaveLength(1);
  });

  it('runs in the injection context of the flow, also from withGuards()', () => {
    const NAME = new InjectionToken('name', { factory: () => 'injected' });
    TestBed.configureTestingModule({
      providers: [
        provideWireloom(
          withGuards({
            canConnect: ({ target }) => target !== inject(NAME),
            beforeConnect: (connection) => ({ ...connection, id: inject(NAME) }),
          }),
        ),
      ],
    });
    const flow = createConnectFlow();
    connect(flow);
    expect(flow.own.edges()[0]?.id).toBe('injected');
  });

  it.each<[string, () => never | Promise<never>]>([
    [
      'throws',
      () => {
        throw new Error('no');
      },
    ],
    ['rejects', () => Promise.reject(new Error('no'))],
  ])('that %s adds nothing, is reported, and the connection still ends', async (_, beforeConnect) => {
    TestBed.configureTestingModule({ rethrowApplicationErrors: false });
    const reported = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const flow = createConnectFlow({ options: { beforeConnect } });
    connect(flow);
    await vi.waitFor(() => {
      expect(reported).toHaveBeenCalled();
    });
    expect([flow.connected(), flow.names()]).toEqual([[], ['connectStart', 'connectEnd']]);
    expect(flow.state.connection().inProgress).toBe(false);
  });
});

describe('the new edge', () => {
  it('is only announced where the flow may not write', () => {
    const controlled = createConnectFlow({ options: { controlled: true } });
    const declared = createConnectFlow({ bound: false });
    for (const flow of [controlled, declared]) {
      connect(flow);
      expect([flow.connected(), flow.committed]).toEqual([[], []]);
      expect(flow.names()).toEqual(['connectStart', 'connect', 'connectEnd']);
    }
  });

  it('gets its id from withIdFactory()', () => {
    TestBed.configureTestingModule({
      providers: [provideWireloom(withIdFactory((kind) => `${kind}-1`))],
    });
    const flow = createConnectFlow();
    connect(flow);
    expect(flow.own.edges()).toEqual([{ id: 'edge-1', source: 'a', target: 'b' }]);
  });

  it('is what undoing the transaction removes, and nothing else', () => {
    const before: Edge[] = [{ id: 'other', source: 'b', target: 'c' }];
    const flow = createConnectFlow({ edges: before });
    connect(flow);
    const [made] = flow.committed;
    if (!made) throw new Error('There is no transaction.');
    flow.transactions.commit(made.inverse, { origin: 'history' });
    expect(flow.own.edges()).toEqual(before);
  });
});

describe('connection.cancel', () => {
  it('ends a dragged connection, and what the pointer does then is nothing', () => {
    const flow = createConnectFlow();
    const can = flow.commands.canExecute('connection.cancel');
    expect(can()).toBe(false);
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(b, onHandle('b', 'target'));
    expect(can()).toBe(true);
    void flow.commands.execute('connection.cancel');
    expect(flow.last('connectEnd')).toMatchObject({ event: null });
    expect([flow.names(), can()]).toEqual([['connectStart', 'connectEnd'], false]);
    flow.driver.move(at(1, 1));
    flow.driver.up();
    expect([flow.names(), flow.connected()]).toEqual([[], []]);
  });

  it('ends a connection that waits for its second click, and both when both are there', () => {
    const flow = createConnectFlow();
    flow.click('a', 'source');
    expect(flow.commands.canExecute('connection.cancel')()).toBe(true);
    void flow.commands.execute('connection.cancel');
    expect([flow.names(), flow.state.clickStart()]).toEqual([['clickConnectStart', 'clickConnectEnd'], null]);
    flow.click('a', 'source');
    flow.driver.down(source(400, 0), onHandle('c', 'source'));
    flow.driver.move(at(600, 300), paneTarget);
    void flow.commands.execute('connection.cancel');
    expect(flow.names()).toEqual(['clickConnectStart', 'connectStart', 'connectEnd', 'clickConnectEnd']);
  });

  it('can be run by a handler of the connection', () => {
    const flow = createConnectFlow();
    flow.events.on('connectStart', () => void flow.commands.execute('connection.cancel'));
    connect(flow);
    expect([flow.names(), flow.connected()]).toEqual([['connectStart', 'connectEnd'], []]);
  });

  it('has no key', () => {
    const flow = createConnectFlow();
    flow.injector.get(Keymap);
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(at(300, 400), paneTarget);
    flow.driver.key('Escape');
    expect(flow.state.connection().inProgress).toBe(true);
  });
});

describe('injectConnection', () => {
  it('has the shape of upstream, and with a selector changes only with what it selects', () => {
    const flow = createConnectFlow({ nodes: three() });
    const { all, to } = runInInjectionContext(flow.injector, () => ({
      all: injectConnection(),
      to: injectConnection(({ inProgress, toNode }) => ({ inProgress, to: toNode?.id })),
    }));
    expect(all()).toEqual({
      ...{ inProgress: false, isValid: null, from: null, fromHandle: null, fromPosition: null, fromNode: null },
      ...{ to: null, toHandle: null, toPosition: null, toNode: null, pointer: null },
    });
    flow.driver.down(a, onHandle('a', 'source'));
    flow.driver.move(at(300, 400), paneTarget);
    const [before, selected] = [all(), to()];
    expect(selected).toEqual({ inProgress: true, to: undefined });
    flow.driver.move(at(310, 400), paneTarget);
    expect(all()).not.toBe(before);
    expect(to()).toBe(selected);
    flow.driver.move(b, onHandle('b', 'target'));
    expect(to()).toEqual({ inProgress: true, to: 'b' });
  });
});

it('drops an answer that comes after the flow has gone', async () => {
  let answer: (edge: Connection) => void = () => undefined;
  const flow = createConnectFlow({
    options: { beforeConnect: () => new Promise<Connection>((resolve) => (answer = resolve)) },
  });
  connect(flow);
  TestBed.resetTestingModule();
  answer(ab);
  await Promise.resolve();
  expect(flow.names()).toEqual(['connectStart', 'connectEnd']);
});
