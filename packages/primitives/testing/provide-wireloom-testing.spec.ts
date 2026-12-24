// What provideWireloomTesting() makes the same on every run: sizes, ids, transitions and time.
import { TestBed } from '@angular/core/testing';
import { BrowserClock, type FlowRuntime } from '@wireloom/primitives';
import { FlowHarness, ManualClock, provideWireloomTesting } from '@wireloom/primitives/testing';
import { HeadlessPage, openHeadlessPage } from './headless-page.test-d';

describe('sizes', () => {
  it('are there after the first render, from the data or from the options', async () => {
    const { flow, page } = openHeadlessPage({
      nodeSize: ({ id }) => ({ width: id === 'a' ? 60 : 80, height: 20 }),
      containerSize: { width: 1000, height: 500 },
    });
    expect(flow.nodes().map((node) => node.bounds())).toMatchObject([
      { width: 60, height: 20 },
      { width: 80, height: 20 },
      { width: 200, height: 90 },
    ]);
    expect(flow.runtime.nodes.nodesInitialized()).toBe(true);
    expect(flow.runtime.viewport.size()).toEqual({ width: 1000, height: 500 });
    page.width.set(700);
    await flow.settle();
    expect(flow.runtime.viewport.size()).toEqual({ width: 700, height: 500 });
  });

  it('follow the data, and nodes that come, hide and show', async () => {
    const { flow } = openHeadlessPage();
    const { nodes } = flow.runtime;
    nodes.addNodes({ id: 'd', position: { x: 0, y: 400 }, data: {}, hidden: true });
    nodes.updateNode('c', { width: 120 });
    await flow.settle();
    expect(flow.node('c').bounds()).toMatchObject({ width: 120, height: 90 });
    expect(flow.edge('a-c').endpoints()).toMatchObject({ targetX: 297 });
    expect(flow.node('c').handle('source', 'no').position()).toEqual({ x: 420, y: 360 });
    expect(nodes.measured('d')).toBeUndefined();
    nodes.updateNode('d', { hidden: false });
    await flow.settle();
    expect(nodes.measured('d')).toEqual({ width: 150, height: 40 });
    nodes.setNodes((all) => all.filter(({ id }) => id !== 'd'));
    await flow.settle();
    flow.runtime.measurer.request();
    flow.runtime.measurer.request(['d', 'nobody']);
    await flow.settle();
    expect(flow.nodeIds()).toEqual(['a', 'b', 'c']);
  });

  it('put a handle where the test says', () => {
    const { flow } = openHeadlessPage({
      handlePosition: ({ node, nodeSize, id, type, position }) =>
        type === 'source' && position === 'right' && id === null
          ? { x: nodeSize.width, y: node.id === 'a' ? 5 : 9 }
          : undefined,
    });
    expect(flow.node('a').handle('source').position()).toEqual({ x: 150, y: 5 });
    expect(flow.node('a').handle('target').position()).toEqual({ x: 0, y: 20 });
  });

  it('spread handles over every side', () => {
    const { flow } = openHeadlessPage();
    const { handles, measurer, nodes } = flow.runtime;
    for (const side of ['top', 'bottom'] as const) {
      handles.register({
        nodeId: 'a',
        id: side,
        type: 'source',
        element: document.createElement('i'),
        position: () => side,
        connectable: () => true,
        connectableStart: () => true,
        connectableEnd: () => true,
        isValidConnection: () => undefined,
      });
    }
    measurer.flush();
    expect(nodes.handles('a')?.source?.map(({ id, x, y }) => [id, x + 3, y + 3])).toEqual(
      expect.arrayContaining([
        ['top', 75, 0],
        ['bottom', 75, 40],
      ]),
    );
  });

  it('are gone with the flow', () => {
    const { fixture, flow } = openHeadlessPage();
    const { measurer } = flow.runtime;
    expect(measurer.containerRect()).toEqual({ x: 0, y: 0, width: 800, height: 600 });
    fixture.destroy();
    expect(measurer.containerRect()).toBeNull();
  });
});

describe('ids', () => {
  it.each([1, 2])('are the same in run %i', async () => {
    const { flow } = openHeadlessPage();
    await flow.connect({ source: 'a', target: 'b' });
    await flow.connect({ source: 'b', target: 'c' });
    expect(flow.edgeIds()).toEqual(['a-c', 'test-edge-1', 'test-edge-2']);
  });
});

const target = { x: 100, y: 50, zoom: 2 };
const transitions: Record<string, (runtime: FlowRuntime) => Promise<boolean>> = {
  setViewport: ({ viewport }) => viewport.setViewport(target, { duration: 300 }),
  zoomBy: ({ viewport }) => viewport.zoomBy(2, { duration: 300 }),
  zoomTo: ({ viewport }) => viewport.zoomTo(2, { duration: 300 }),
  setCenter: ({ viewport }) => viewport.setCenter(9, 9, { zoom: 2, duration: 300 }),
  fitBounds: ({ viewport }) => viewport.fitBounds({ x: 0, y: 0, width: 9, height: 9 }, { duration: 300 }),
};

describe('transitions', () => {
  it.each(Object.entries(transitions))('jump: %s', async (_name, move) => {
    const { flow } = openHeadlessPage();
    const done = move(flow.runtime);
    expect(flow.viewport().zoom).toBe(2);
    expect(await done).toBe(true);
    const { clock } = flow.runtime;
    expect(clock instanceof ManualClock && clock.scheduled).toBe(0);
  });

  it('jump after a double click as well', async () => {
    const { flow } = openHeadlessPage();
    flow.driver.doubleClick({ x: 0, y: 0 });
    await flow.settle();
    expect(flow.viewport()).toEqual({ x: 0, y: 0, zoom: 2 });
  });

  it('take their time on the clock when the test asks for it', async () => {
    const { flow } = openHeadlessPage({ animate: true });
    let finished: boolean | undefined;
    void flow.runtime.viewport.setViewport(target, { duration: 300 }).then((result) => (finished = result));
    await flow.settle();
    expect(flow.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    await flow.advance(299);
    expect(finished).toBeUndefined();
    expect(flow.viewport()).not.toEqual(target);
    await flow.advance(1);
    expect(finished).toBe(true);
    expect(flow.viewport()).toEqual(target);
  });
});

describe('time', () => {
  /** Who asks the browser for a frame or a timer, without Angular, which renders by itself, and jsdom. */
  function watchBrowser(): () => string[] {
    const stacks: string[] = [];
    for (const name of ['requestAnimationFrame', 'setTimeout', 'setInterval'] as const) {
      const ask = globalThis[name] as (...args: unknown[]) => unknown;
      vi.spyOn(globalThis, name as 'setTimeout').mockImplementation(((...args: unknown[]) => {
        stacks.push(new Error(name).stack ?? '');
        return ask(...args);
      }) as unknown as typeof setTimeout);
    }
    return () => stacks.filter((stack) => !/ChangeDetectionScheduler|scheduleCallback|jsdom/.test(stack));
  }
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is only what the test makes it, and asks the browser for nothing', async () => {
    const strangers = watchBrowser();
    const clock = new ManualClock();
    const { flow } = openHeadlessPage({ clock, animate: true });
    expect(flow.runtime.clock).toBe(clock);
    const { driver } = flow;
    driver.down({ x: 75, y: 20 }, { on: flow.node('a').element });
    driver.move({ x: 80, y: 20 });
    driver.move({ x: 795, y: 300 });
    await flow.settle();
    const before = flow.viewport();
    await flow.settle();
    expect(flow.viewport()).toEqual(before);
    // The auto-pan at the side, a frame at a time, with the node under the pointer.
    await flow.advance(32);
    const after = flow.viewport();
    expect(after.x).toBeLessThan(before.x);
    expect(flow.node('a').position().x).toBeCloseTo(715 - after.x);
    driver.up();
    void flow.runtime.viewport.setViewport(target, { duration: 100 });
    await flow.advance(100);
    expect(flow.viewport()).toEqual(target);
    await flow.zoom(1.1);
    await flow.advance(150);
    expect(strangers()).toEqual([]);
    // The watch does hear a clock of the browser.
    new BrowserClock().frame(() => undefined);
    expect(strangers()).toHaveLength(1);
  });

  it('renders the same frames however the way is divided', async () => {
    const seen: number[][] = [];
    for (const steps of [[40], [10, 10, 20]]) {
      TestBed.resetTestingModule();
      const clock = new ManualClock();
      TestBed.configureTestingModule({ providers: [provideWireloomTesting({ clock })] });
      const flow = FlowHarness.find(TestBed.createComponent(HeadlessPage));
      const frames: number[] = [];
      const again = (time: number): void => {
        if (time % 16 === 0) frames.push(time);
        clock.frame(again);
      };
      clock.frame(again);
      for (const step of steps) await flow.advance(step);
      seen.push(frames);
    }
    expect(seen).toEqual([
      [16, 32],
      [16, 32],
    ]);
  });
});
