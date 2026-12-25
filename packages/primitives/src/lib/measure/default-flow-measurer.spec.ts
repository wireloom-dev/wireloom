import { Component, PLATFORM_ID, effect, runInInjectionContext, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Dimensions, Node } from '@wireloom/kernel';
import { provideWireloom, withClock } from '../config';
import { ManualClock } from '../clock';
import {
  EdgesState,
  FlowClock,
  FlowDiagnostics,
  FlowMeasurer,
  FlowTransactions,
  HandleRegistry,
  NodesState,
  ViewportState,
} from '../contracts';
import { WlFlow } from '../flow';
import {
  FakeEdgesState,
  FakeNodesState,
  FakeTransactions,
  FakeViewportState,
  createFlowInjector,
  provideFake,
  render,
  testNode,
} from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { HandleDescriptor } from '../types';
import { injectUpdateNodeInternals } from './index';

/** What was read from the layout and what was written, in order. */
let log: string[];
let observers: FakeResizeObserver[];

/** The observer of the browser, which jsdom does not have. A test says when it reports. */
class FakeResizeObserver {
  readonly elements = new Set<Element>();
  constructor(private readonly callback: ResizeObserverCallback) {
    observers.push(this);
  }
  observe(element: Element): void {
    this.elements.add(element);
  }
  unobserve(element: Element): void {
    this.elements.delete(element);
  }
  disconnect(): void {
    this.elements.clear();
  }
  report(...elements: Element[]): void {
    this.callback(
      elements.map((target) => ({ target }) as unknown as ResizeObserverEntry),
      this,
    );
  }
}

/** An element with a size and a place in the window. */
function box(size: Dimensions, left = 0, top = 0): HTMLElement & { size: Dimensions } {
  const element = Object.assign(document.createElement('div'), { size });
  Object.defineProperty(element, 'offsetWidth', {
    get: () => {
      log.push('read');
      return element.size.width;
    },
  });
  Object.defineProperty(element, 'offsetHeight', { get: () => element.size.height });
  element.getBoundingClientRect = () => new DOMRect(left, top, element.size.width, element.size.height);
  return element;
}

const handleOf = (nodeId: string, id: string | null, element: Element): HandleDescriptor => ({
  nodeId,
  id,
  type: 'source',
  element,
  position: () => 'right',
  connectable: () => true,
  connectableStart: () => true,
  connectableEnd: () => true,
  isValidConnection: () => undefined,
});

const passes = () => log.join(' ').match(/read(?: read)*/g)?.length ?? 0;
const writes = () => log.filter((entry) => entry !== 'read');

describe('DefaultFlowMeasurer', () => {
  let clock: ManualClock;
  let handles: HandleDescriptor[];

  beforeEach(() => {
    log = [];
    observers = [];
    handles = [];
    clock = new ManualClock();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function setup(nodes: readonly Node[] = [], ...overrides: Provider[]) {
    const injector = createFlowInjector(
      { provide: NodesState, useClass: FakeNodesState },
      { provide: EdgesState, useClass: FakeEdgesState },
      FakeTransactions,
      { provide: FlowTransactions, useExisting: FakeTransactions },
      { provide: ViewportState, useClass: FakeViewportState },
      { provide: FlowClock, useValue: clock },
      provideFake(HandleRegistry, { handlesOf: (id) => handles.filter((handle) => handle.nodeId === id) }),
      provideFake(FlowDiagnostics, { report: (code) => log.push(code) }),
      ...overrides,
    );
    const state = injector.get(NodesState);
    state.setNodes(nodes);
    const setMeasurements = state.setMeasurements.bind(state);
    state.setMeasurements = (measurements) => {
      log.push('measurements');
      setMeasurements(measurements);
    };
    const transactions = injector.get(FakeTransactions);
    const commit = transactions.commit.bind(transactions);
    transactions.commit = (changes, meta) => {
      log.push('transaction');
      return commit(changes, meta);
    };
    const viewport = injector.get(ViewportState);
    const setSize = viewport.setSize.bind(viewport);
    viewport.setSize = (size) => {
      log.push(`size ${size.width.toString()}x${size.height.toString()}`);
      setSize(size);
    };
    return { injector, measurer: injector.get(FlowMeasurer), state, transactions, viewport };
  }

  /** One frame, and the render hook it registers. */
  function frame(): void {
    clock.tick();
    TestBed.tick();
  }

  const unmeasured = (id: string, fields: Partial<Node> = {}): Node => ({
    id,
    position: { x: 0, y: 0 },
    data: {},
    ...fields,
  });

  it('measures a thousand new nodes in one pass and one transaction', () => {
    const nodes = Array.from({ length: 1000 }, (_, i) => unmeasured(`n${i.toString()}`));
    const { measurer, state, transactions } = setup(nodes);
    for (const { id } of nodes) measurer.observeNode(id, box({ width: 100, height: 40 }));
    expect(observers).toHaveLength(1);
    expect(observers[0]?.elements.size).toBe(1000);
    expect(log).toEqual([]);

    // In the render that follows. A frame between the two would show the nodes hidden.
    TestBed.tick();
    expect(clock.scheduled).toBe(0);
    expect(log.filter((entry) => entry === 'read')).toHaveLength(1000);
    expect(passes()).toBe(1);
    expect(writes()).toEqual(['measurements', 'transaction']);
    expect(transactions.committed[0]?.nodeChanges).toHaveLength(1000);
    expect(state.node('n999')?.measured).toEqual({ width: 100, height: 40 });
    expect(state.nodesInitialized()).toBe(true);
  });

  it('reads what was asked for in a render hook, not in the frame', () => {
    const { measurer } = setup([unmeasured('a')]);
    measurer.observeNode('a', box({ width: 1, height: 1 }));
    TestBed.tick();
    expect(passes()).toBe(1);
    log = [];
    measurer.request(['a']);
    TestBed.tick();
    expect(log).toEqual([]);
    clock.tick();
    expect(log).toEqual([]);
    TestBed.tick();
    expect(passes()).toBe(1);
  });

  it('measures what was asked for with a new element, and takes the frame back', () => {
    const { measurer, state } = setup([unmeasured('a'), unmeasured('b')]);
    const element = box({ width: 1, height: 1 });
    measurer.observeNode('a', element);
    TestBed.tick();
    log = [];
    element.size = { width: 3, height: 3 };
    measurer.request(['a']);
    expect(clock.scheduled).toBe(1);
    measurer.observeNode('b', box({ width: 2, height: 2 }));
    TestBed.tick();
    expect(passes()).toBe(1);
    expect(['a', 'b'].map((id) => state.measured(id)?.width)).toEqual([3, 2]);
    expect(clock.scheduled).toBe(0);
  });

  it('follows an element that an effect has made', () => {
    const { injector, measurer, state } = setup([unmeasured('a')]);
    effect(() => measurer.observeNode('a', box({ width: 4, height: 4 })), { injector });
    TestBed.tick();
    expect(state.measured('a')).toEqual({ width: 4, height: 4 });
  });

  it('shares the frame with everything else that moves, and asks for none when idle', () => {
    const { measurer } = setup([unmeasured('a')]);
    expect(clock.scheduled).toBe(0);
    clock.frame(() => undefined, 'auto-pan');
    clock.frame(() => undefined, 'transition');
    measurer.observeNode('a', box({ width: 1, height: 1 }));
    TestBed.tick();
    measurer.request(['a']);
    expect(clock.scheduled).toBe(1);
    frame();
    expect(clock.scheduled).toBe(0);
  });

  it('measures a node when the browser reports a new size, and tells the application once', () => {
    const { measurer, transactions, state } = setup([unmeasured('a')]);
    const element = box({ width: 100, height: 40 });
    measurer.observeNode('a', element);
    frame();
    // The report every new element gets says nothing new.
    observers[0]?.report(element);
    expect(clock.scheduled).toBe(0);

    element.size = { width: 200, height: 40 };
    observers[0]?.report(element);
    frame();
    expect(state.measured('a')).toEqual({ width: 200, height: 40 });
    expect(transactions.committed.map(({ nodeChanges, meta }) => ({ nodeChanges, meta }))).toEqual(
      [100, 200].map((width) => ({
        nodeChanges: [{ id: 'a', type: 'dimensions', dimensions: { width, height: 40 } }],
        meta: { origin: 'api', label: 'measure' },
      })),
    );
  });

  it('measures again when the first report says something new', () => {
    const { measurer, state } = setup([unmeasured('a')]);
    const element = box({ width: 100, height: 40 });
    measurer.observeNode('a', element);
    frame();
    element.size = { width: 120, height: 40 };
    observers[0]?.report(element);
    frame();
    expect(state.measured('a')?.width).toBe(120);
  });

  it('keeps the sizes when the application ignores the changes', () => {
    const { measurer, state } = setup(
      [unmeasured('a')],
      provideFake(FlowTransactions, { commit: () => undefined, transact: (fn) => fn() }),
    );
    measurer.observeNode('a', box({ width: 70, height: 30 }));
    frame();
    expect(state.node('a')?.measured).toBeUndefined();
    expect(state.measured('a')).toEqual({ width: 70, height: 30 });
  });

  it('prefers the measured size to the declared one', () => {
    const { measurer, state } = setup([testNode('a', 0, 0)]);
    measurer.observeNode('a', box({ width: 150, height: 60 }));
    frame();
    expect(state.geometry('a')?.dimensions).toEqual({ width: 150, height: 60 });
  });

  it('leaves out nodes that are hidden, gone or without a size', () => {
    const { measurer } = setup([unmeasured('hidden', { hidden: true }), unmeasured('closed')]);
    measurer.observeNode('hidden', box({ width: 1, height: 1 }));
    measurer.observeNode('gone', box({ width: 1, height: 1 }));
    measurer.observeNode('closed', box({ width: 0, height: 0 }));
    measurer.request(['never observed']);
    frame();
    expect(writes()).toEqual([]);
  });

  it('answers several requests in one frame with one pass, also when no size changed', () => {
    const element = box({ width: 100, height: 40 }, 10, 10);
    let left = 100;
    const handle = box({ width: 6, height: 6 });
    handle.getBoundingClientRect = () => new DOMRect(left, 20, 6, 6);
    handles = [handleOf('a', null, handle)];
    const { injector, measurer, state, transactions } = setup([unmeasured('a'), unmeasured('b')]);
    measurer.observeNode('a', element);
    measurer.observeNode('b', box({ width: 1, height: 1 }));
    frame();
    expect(state.handles('a')?.source?.[0]).toMatchObject({ x: 90, y: 10 });

    log = [];
    left = 50;
    const update = runInInjectionContext(injector, injectUpdateNodeInternals);
    update('a');
    update(['a', 'b']);
    measurer.request();
    expect(clock.scheduled).toBe(1);
    frame();
    expect(passes()).toBe(1);
    expect(writes()).toEqual(['measurements']);
    expect(state.handles('a')?.source?.[0]).toMatchObject({ x: 40, y: 10 });
    expect(transactions.committed).toHaveLength(1);
  });

  it('measures at once when it is told to, and not again in the frame', () => {
    const { measurer, state } = setup([unmeasured('a')]);
    measurer.observeNode('a', box({ width: 100, height: 40 }));
    measurer.flush();
    expect(state.measured('a')).toEqual({ width: 100, height: 40 });
    expect(clock.scheduled).toBe(0);
    measurer.request();
    clock.tick();
    measurer.flush();
    expect(passes()).toBe(2);
    TestBed.tick();
    expect(passes()).toBe(2);
    measurer.flush();
    expect(passes()).toBe(2);
  });

  it('forgets a node that ends, and takes the frame back', () => {
    const { measurer } = setup([unmeasured('a')]);
    const element = box({ width: 1, height: 1 });
    const end = measurer.observeNode('a', element);
    measurer.request();
    end();
    end();
    TestBed.tick();
    expect(log).toEqual([]);
    expect(clock.scheduled).toBe(0);
    expect(observers[0]?.elements.size).toBe(0);
    observers[0]?.report(element);
    expect(clock.scheduled).toBe(0);
  });

  it('follows the last element of a node and the last node of an element', () => {
    const { measurer, state } = setup([unmeasured('a'), unmeasured('b')]);
    const first = box({ width: 1, height: 1 });
    const second = box({ width: 2, height: 2 });
    const endFirst = measurer.observeNode('a', first);
    measurer.observeNode('a', second);
    endFirst();
    frame();
    expect(state.measured('a')).toEqual({ width: 2, height: 2 });

    const endSecond = measurer.observeNode('b', second);
    endSecond();
    const third = measurer.observeNode('b', second);
    expect(observers[0]?.elements).toEqual(new Set([second]));
    frame();
    expect(state.measured('b')).toEqual({ width: 2, height: 2 });
    third();
  });

  it('keeps an element observed that has got another id', () => {
    const { measurer, state } = setup([unmeasured('a'), unmeasured('b')]);
    const element = box({ width: 1, height: 1 });
    const endOld = measurer.observeNode('a', element);
    measurer.observeNode('b', element);
    endOld();
    expect(observers[0]?.elements).toEqual(new Set([element]));
    frame();
    expect(state.measured('a')).toBeUndefined();
    expect(state.measured('b')).toEqual({ width: 1, height: 1 });
  });

  it('ends with the flow', () => {
    const { measurer } = setup([unmeasured('a')]);
    measurer.observeNode('a', box({ width: 1, height: 1 }));
    TestBed.tick();
    measurer.request();
    expect(clock.scheduled).toBe(1);
    TestBed.resetTestingModule();
    expect(clock.scheduled).toBe(0);
    expect(observers[0]?.elements.size).toBe(0);
  });

  it('follows the size of the container and knows where it is', () => {
    const { measurer, viewport } = setup();
    expect(measurer.containerRect()).toBeNull();
    const element = box({ width: 640, height: 480 }, 5, 7);
    const end = measurer.observeContainer(element);
    expect(measurer.containerRect()).toEqual({ x: 5, y: 7, width: 640, height: 480 });
    frame();
    element.size = { width: 320, height: 240 };
    observers[0]?.report(element);
    frame();
    expect(writes()).toEqual(['size 640x480', 'size 320x240']);
    expect(viewport.size()).toEqual({ width: 320, height: 240 });
    end();
    expect(measurer.containerRect()).toBeNull();
    expect(observers[0]?.elements.size).toBe(0);
  });

  it('keeps a container that took the place of another one', () => {
    const { measurer } = setup();
    const end = measurer.observeContainer(box({ width: 1, height: 1 }));
    measurer.observeContainer(box({ width: 2, height: 2 }));
    end();
    expect(measurer.containerRect()?.width).toBe(2);
  });

  it('reports a container without a size and goes on with the size upstream takes', () => {
    const { measurer } = setup();
    measurer.observeContainer(box({ width: 640, height: 0 }));
    frame();
    expect(writes()).toEqual(['004', 'size 640x500']);
  });

  it('leaves a container alone that is not shown', () => {
    const { measurer } = setup();
    const element = Object.assign(box({ width: 0, height: 0 }), { checkVisibility: () => false });
    measurer.observeContainer(element);
    frame();
    expect(log).toEqual([]);
  });

  it('measures nothing where there is no layout', () => {
    vi.unstubAllGlobals();
    const { measurer } = setup([unmeasured('a')]);
    measurer.observeContainer(document.createElement('div'));
    measurer.observeNode('a', document.createElement('div'))();
    expect(clock.scheduled).toBe(0);
  });

  describe('without a browser', () => {
    it('attaches nothing and schedules nothing', () => {
      TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
      const scheduled = vi.spyOn(clock, 'frame');
      const { measurer, state } = setup([
        testNode('sized', 0, 0, { initialWidth: 1, initialHeight: 1 }),
        unmeasured('initial', { initialWidth: 70, initialHeight: 30 }),
      ]);
      const element = box({ width: 1, height: 1 });
      measurer.observeNode('sized', element)();
      measurer.observeNode('sized', element);
      measurer.observeContainer(element)();
      measurer.observeContainer(element);
      measurer.request();
      measurer.flush();
      expect(measurer.containerRect()).toBeNull();
      expect(observers).toEqual([]);
      expect(scheduled).not.toHaveBeenCalled();
      expect(log).toEqual([]);

      // The sizes and the handles of the data stand.
      expect(state.geometry('sized')?.dimensions).toEqual({ width: 100, height: 40 });
      expect(state.geometry('initial')?.dimensions).toEqual({ width: 70, height: 30 });
      expect(state.handles('sized')?.source).toMatchObject([{ x: 49, y: 38, width: 2, height: 2 }]);
    });
  });

  it('writes the size of the container once it is measured, and leaves the inputs to the viewport', async () => {
    const sizes: Dimensions[] = [];
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);

    @Component({ imports: [WlFlow], template: '<div wlFlow [width]="width()" [height]="600"></div>' })
    class Page {
      readonly width = signal(800);
    }

    const { component, fixture } = await render(Page, [
      provideWireloom(withClock(clock)),
      {
        provide: FLOW_OVERRIDES,
        useValue: [
          {
            provide: ViewportState,
            useFactory: () =>
              Object.assign(new FakeViewportState(), { setSize: (size: Dimensions) => sizes.push(size) }),
          },
          provideFake(FlowDiagnostics, { report: () => undefined }),
        ],
      },
    ]);
    // Written in the render that has made it: no frame has passed.
    expect(sizes).toEqual([{ width: 300, height: 200 }]);
    component.width.set(900);
    await fixture.whenStable();
    expect(sizes).toHaveLength(1);
  });
});
