import { APP_ID, Component, Directive, ErrorHandler, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import {
  Wireloom,
  applyNodeChanges,
  provideFlow,
  type CommittedTransaction,
  type Edge,
  type Node,
  type NodeChangeset,
} from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { injectAutoLayout } from './inject-auto-layout';
import type { AutoLayoutOptions } from './auto-layout-options';
import type { LayoutEngine, LayoutGraph, LayoutResult } from './layout-engine';
import { workerEngine } from './worker-engine';

/** Puts the nodes below each other, 100 apart, and counts. With `hold` an answer waits until it is let go. */
class Column implements LayoutEngine {
  readonly asked: LayoutGraph[] = [];
  readonly signals: AbortSignal[] = [];
  readonly release = vi.fn();
  hold = false;
  /** Where the column stands. */
  gap = 100;
  private readonly waiting: (() => void)[] = [];

  layout(graph: LayoutGraph, abort: AbortSignal): LayoutResult | Promise<LayoutResult> {
    this.asked.push(graph);
    this.signals.push(abort);
    const result = { positions: graph.nodes.map(({ id }, index) => ({ id, x: 0, y: index * this.gap })) };
    if (!this.hold) return result;
    return new Promise((resolve) => {
      this.waiting.push(() => {
        resolve(result);
      });
    });
  }
  letGo() {
    this.waiting.splice(0).forEach((go) => {
      go();
    });
  }
}

const template = '<wire-loom [(nodes)]="nodes" [(edges)]="edges" />';

@Directive()
abstract class Page {
  static options: Partial<AutoLayoutOptions> = {};
  readonly engine = new Column();
  readonly options = signal<AutoLayoutOptions>({ engine: this.engine, ...Page.options });
  readonly layout = injectAutoLayout(this.options);
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 400, y: 0 }, data: {} },
    { id: 'b', position: { x: 400, y: 0 }, data: {} },
    { id: 'c', position: { x: 400, y: 0 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}

@Component({ imports: [Wireloom], providers: [provideFlow()], template })
class Plain extends Page {}

async function open<T extends Page>(
  type: Type<T>,
  options: Partial<AutoLayoutOptions> = {},
  prepare?: (page: T) => void,
) {
  Page.options = options;
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(type);
  const page = fixture.componentInstance;
  prepare?.(page);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => {
    if (step.meta.label !== 'measure') steps.push(step);
  });
  /** Until every promise that is kept already has been heard. */
  const settle = async () => {
    for (let i = 0; i < 10; i++) await flow.settle();
  };
  await settle();
  return { page, flow, fixture, steps, settle, engine: page.engine };
}

const places = (page: Page) =>
  page.nodes().map(({ id, position }) => `${id} ${position.x.toString()},${position.y.toString()}`);
const COLUMN = ['a 0,0', 'b 0,100', 'c 0,200'];
const START = ['a 400,0', 'b 400,0', 'c 400,0'];

describe('run', () => {
  it('gives the nodes and edges to the engine and moves the nodes in one transaction, which undo takes back', async () => {
    const { page, flow, steps, settle, engine } = await open(Plain, {
      direction: 'LR',
      nodeSpacing: 7,
      layerSpacing: 9,
    });
    const arrived = page.layout.run();
    await settle();
    expect(page.layout.running()).toBe(true);
    await flow.advance(400);
    expect(await arrived).toBe(true);
    expect(page.layout.running()).toBe(false);
    expect(engine.asked).toHaveLength(1);
    expect(engine.asked[0]).toMatchObject({
      nodes: [{ id: 'a', width: 150, height: 40, x: 400, y: 0, fixed: false }, { id: 'b' }, { id: 'c' }],
      edges: [{ id: 'ab', source: 'a', target: 'b' }],
      direction: 'LR',
      nodeSpacing: 7,
      layerSpacing: 9,
      incremental: false,
    });
    expect(structuredClone(engine.asked[0])).toEqual(engine.asked[0]);
    expect(places(page)).toEqual(COLUMN);
    expect(steps.map(({ meta }) => [meta.origin, meta.label])).toEqual([['api', 'layout']]);
    flow.runtime.transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    expect(places(page)).toEqual(START);
  });

  it('moves the nodes on the clock of the flow, slowly at both ends', async () => {
    const { page, flow, settle } = await open(Plain, { duration: 320 });
    void page.layout.run();
    await settle();
    const c = () => flow.node('c').position();
    expect(c()).toEqual({ x: 400, y: 0 });
    await flow.advance(80);
    expect(c()).toEqual({ x: 375, y: 12.5 });
    await flow.advance(80);
    expect(c()).toEqual({ x: 200, y: 100 });
    await flow.advance(80);
    expect(c()).toEqual({ x: 25, y: 187.5 });
    await flow.advance(80);
    expect(c()).toEqual({ x: 0, y: 200 });
  });

  it('puts the nodes in place at once without a duration, and for somebody who wants less motion', async () => {
    const { page, flow } = await open(Plain, { duration: 0 });
    expect(await page.layout.run()).toBe(true);
    expect(places(page)).toEqual(COLUMN);
    page.engine.gap = 50;
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    expect(await page.layout.run({ duration: 300, restart: true })).toBe(true);
    vi.unstubAllGlobals();
    expect(flow.node('c').position()).toEqual({ x: 0, y: 100 });
  });

  it('writes nothing when every node is in its place, and is done with an empty flow', async () => {
    const { page, steps, settle, engine } = await open(Plain, { duration: 0 });
    await page.layout.run();
    steps.length = 0;
    expect(await page.layout.run()).toBe(true);
    expect(steps).toEqual([]);
    page.nodes.set([]);
    await settle();
    engine.asked.length = 0;
    expect(await page.layout.run()).toBe(true);
    expect(engine.asked).toEqual([]);
  });

  it('takes other options for one layout', async () => {
    const { page, engine } = await open(Plain, { duration: 0 });
    const other = new Column();
    other.gap = 10;
    await page.layout.run({ engine: other, direction: 'RL' });
    expect(engine.asked).toEqual([]);
    expect(other.asked[0]?.direction).toBe('RL');
    expect(places(page)).toEqual(['a 0,0', 'b 0,10', 'c 0,20']);
  });

  it('respects the origin of the nodes', async () => {
    const { page } = await open(Plain, { duration: 0 }, ({ nodes }) => {
      nodes.update((all) => all.map((node) => ({ ...node, origin: [0.5, 1] as [number, number] })));
    });
    await page.layout.run();
    expect(page.engine.asked[0]?.nodes[0]).toMatchObject({ x: 325, y: -40 });
    expect(places(page)).toEqual(['a 75,40', 'b 75,140', 'c 75,240']);
  });

  it('turns the handles into the direction when it is told to, in the same step', async () => {
    const { page, flow, steps, settle } = await open(Plain, { direction: 'LR', turnHandles: true });
    const arrived = page.layout.run();
    await settle();
    await flow.advance(400);
    await arrived;
    expect(page.nodes().map(({ sourcePosition, targetPosition }) => [sourcePosition, targetPosition])).toEqual(
      Array(3).fill(['right', 'left']),
    );
    expect(steps).toHaveLength(1);
    flow.runtime.transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
    expect(flow.node('a').data()).not.toHaveProperty('sourcePosition');
    expect(places(page)).toEqual(START);
  });

  it('arranges children inside their parent, and gives the parent its size in the same step', async () => {
    const { page, flow, steps, settle } = await open(
      Plain,
      { padding: { top: 30, right: 20, bottom: 10, left: 5 } },
      (p) => {
        p.nodes.set([
          { id: 'g', type: 'group', position: { x: 0, y: 0 }, width: 400, height: 40, data: {} },
          { id: 'a', parentId: 'g', extent: 'parent', position: { x: 0, y: 0 }, data: {} },
          { id: 'b', parentId: 'g', extent: 'parent', position: { x: 250, y: 0 }, data: {} },
        ]);
      },
    );
    const arrived = page.layout.run();
    await settle();
    await flow.advance(160);
    // On the way a child never sticks out of its parent.
    const { width = 0, height = 0 } = flow.node('g').data();
    expect(flow.node('b').position().y + 40).toBeLessThanOrEqual(height);
    expect(flow.node('b').position().x + 150).toBeLessThanOrEqual(width);
    expect(height).toBeGreaterThan(40);
    await flow.advance(400);
    await arrived;
    expect(places(page)).toEqual(['g 0,0', 'a 5,30', 'b 5,130']);
    expect(flow.node('g').data()).toMatchObject({ width: 175, height: 180 });
    expect(steps).toHaveLength(1);
  });

  it('rejects with the error of the engine, and works the next time', async () => {
    const { page } = await open(Plain, { duration: 0 });
    const failing: LayoutEngine = { layout: () => Promise.reject(new Error('no')) };
    await expect(page.layout.run({ engine: failing })).rejects.toThrow('no');
    expect(page.layout.running()).toBe(false);
    expect(await page.layout.run()).toBe(true);
  });

  it('starts from the layout before it, and forgets it when told to or for another engine', async () => {
    const { page, engine } = await open(Plain, { duration: 0 });
    const grow = () => {
      page.edges.update((edges) => [...edges, { id: `e${edges.length.toString()}`, source: 'b', target: 'c' }]);
    };
    await page.layout.run();
    await page.layout.run();
    expect(engine.asked).toHaveLength(1);
    grow();
    await page.layout.run();
    expect(engine.asked.map(({ incremental }) => incremental)).toEqual([false, true]);
    await page.layout.run({ restart: true });
    expect(engine.asked[2]?.incremental).toBe(false);
    const other = new Column();
    await page.layout.run({ engine: other });
    expect(other.asked[0]?.incremental).toBe(false);
  });
});

describe('which nodes', () => {
  it('leaves a hidden node alone with everything in it, and the edges of both', async () => {
    const { page, engine } = await open(Plain, { duration: 0 }, ({ nodes, edges }) => {
      nodes.update((all) => [
        ...all,
        { id: 'h', hidden: true, position: { x: 7, y: 7 }, data: {} },
        { id: 'i', parentId: 'h', position: { x: 8, y: 8 }, data: {} },
      ]);
      edges.update((all) => [
        ...all,
        { id: 'ah', source: 'a', target: 'h' },
        { id: 'ia', source: 'i', target: 'a' },
        { id: 'bc', source: 'b', target: 'c', hidden: true },
      ]);
    });
    await page.layout.run();
    expect(engine.asked.map(({ nodes, edges }) => [nodes.map(({ id }) => id), edges.map(({ id }) => id)])).toEqual([
      [['a', 'b', 'c'], ['ab']],
    ]);
    expect(places(page)).toEqual([...COLUMN, 'h 7,7', 'i 8,8']);
  });

  it('leaves a node that cannot be dragged where it is, or the ones the application names', async () => {
    const { page } = await open(Plain, { duration: 0 }, ({ nodes }) => {
      nodes.update((all) => all.map((node) => (node.id === 'b' ? { ...node, draggable: false } : node)));
    });
    await page.layout.run();
    expect(places(page)).toEqual(['a 400,-100', 'b 400,0', 'c 400,100']);
    await page.layout.run({ fixed: ({ id }) => id === 'a' });
    expect(places(page)).toEqual(['a 400,-100', 'b 400,0', 'c 400,100']);
    await page.layout.run({ fixed: () => false });
    expect(places(page)).toEqual(COLUMN);
  });

  it('waits until every node has its size', async () => {
    const { page, flow, engine, settle } = await open(Plain, { duration: 0 });
    page.nodes.update((all) => [...all, { id: 'd', position: { x: 0, y: 0 }, data: {} }]);
    const arrived = page.layout.run();
    expect(engine.asked).toEqual([]);
    await settle();
    expect(await arrived).toBe(true);
    expect(engine.asked[0]?.nodes.map(({ width }) => width)).toEqual([150, 150, 150, 150]);
    expect(flow.node('d').position()).toEqual({ x: 0, y: 300 });
  });

  it('gives a large graph to the engine one frame after it has collected it, unless it is taken back', async () => {
    const { page, flow, engine, settle } = await open(Plain, { duration: 0 });
    page.nodes.set(
      Array.from({ length: 1000 }, (_, id): Node => ({
        id: String(id),
        position: { x: 0, y: 0 },
        width: 10,
        height: 10,
        data: {},
      })),
    );
    await settle();
    const first = page.layout.run();
    await settle();
    page.layout.cancel();
    expect(await first).toBe(false);
    const second = page.layout.run();
    await settle();
    expect(engine.asked).toEqual([]);
    await flow.advance(16);
    expect(await second).toBe(true);
    expect(engine.asked).toHaveLength(1);
    // A thousand nodes in jsdom: 2 s alone, more than 5 s beside other builds. It is no test of speed.
  }, 20_000);

  it('stops waiting when it is taken back', async () => {
    const { page, engine, settle } = await open(Plain, { duration: 0 });
    page.nodes.update((all) => [...all, { id: 'd', position: { x: 0, y: 0 }, data: {} }]);
    const arrived = page.layout.run();
    page.layout.cancel();
    expect(await arrived).toBe(false);
    await settle();
    expect(engine.asked).toEqual([]);
  });
});

describe('while a layout is computed', () => {
  async function computing() {
    const opened = await open(Plain, { duration: 0 });
    opened.engine.hold = true;
    const arrived = opened.page.layout.run();
    await opened.settle();
    expect(opened.engine.asked).toHaveLength(1);
    return { ...opened, arrived };
  }

  it('a node the user moves stays where they put it, and one they still hold stays with them', async () => {
    const { page, flow, engine, arrived } = await computing();
    await flow.node('b').drag({ x: 30, y: 40 });
    flow.driver.down({ x: 410, y: 10 }, { on: flow.node('c').element });
    flow.driver.move({ x: 420, y: 10 });
    flow.driver.move({ x: 460, y: 60 });
    const held = flow.node('c').position();
    engine.letGo();
    expect(await arrived).toBe(true);
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
    expect(flow.node('b').position()).toEqual({ x: 430, y: 40 });
    expect(held).not.toEqual({ x: 400, y: 0 });
    expect(flow.node('c').position()).toEqual(held);
    flow.driver.up();
    await flow.settle();
    expect(page.nodes()[2]?.position).toEqual(held);
  });

  it('a node that is removed stays away, one that is added and one that gets a parent stay where they are', async () => {
    const { page, flow, engine, arrived } = await computing();
    flow.runtime.nodes.changeParent('c', 'a');
    flow.runtime.nodes.addNodes({ id: 'new', position: { x: 1, y: 2 }, data: {} });
    flow.runtime.nodes.setNodes((nodes) => nodes.filter(({ id }) => id !== 'b'));
    engine.letGo();
    expect(await arrived).toBe(true);
    await flow.settle();
    expect(places(page)).toEqual(['a 0,0', 'c 0,0', 'new 1,2']);
  });

  it('a second layout takes its place, and the late result of the first is not applied', async () => {
    const { page, engine, arrived, settle, steps } = await computing();
    engine.gap = 10;
    const second = page.layout.run();
    await settle();
    expect(engine.signals.map(({ aborted }) => aborted)).toEqual([true, false]);
    expect(await arrived).toBe(false);
    expect(page.layout.running()).toBe(true);
    engine.letGo();
    expect(await second).toBe(true);
    await settle();
    expect(places(page)).toEqual(['a 0,0', 'b 0,10', 'c 0,20']);
    expect(steps).toHaveLength(1);
  });

  it('cancel() ends it, whether the engine listens or not', async () => {
    const { page, engine, arrived, steps, settle } = await computing();
    page.layout.cancel();
    expect(await arrived).toBe(false);
    expect(page.layout.running()).toBe(false);
    engine.letGo();
    await settle();
    expect(steps).toEqual([]);
    expect(places(page)).toEqual(START);
  });

  it('an engine that rejects because it was stopped is no error', async () => {
    const { page } = await open(Plain, { duration: 0 });
    const engine: LayoutEngine = {
      layout: (_, abort) =>
        new Promise((_resolve, reject) => {
          abort.addEventListener('abort', () => {
            reject(new Error('stopped'));
          });
        }),
    };
    const arrived = page.layout.run({ engine });
    await Promise.resolve();
    page.layout.cancel();
    expect(await arrived).toBe(false);
  });

  it('the end of the flow stops the engine and lets it go', async () => {
    const { fixture, engine, arrived, page } = await computing();
    fixture.destroy();
    expect(await arrived).toBe(false);
    expect(engine.signals[0]?.aborted).toBe(true);
    expect(engine.release).toHaveBeenCalledTimes(1);
    expect(places(page)).toEqual(START);
  });
});

describe('while the nodes travel', () => {
  async function travelling() {
    const opened = await open(Plain, { duration: 320 });
    const arrived = opened.page.layout.run();
    await opened.settle();
    await opened.flow.advance(160);
    expect(opened.flow.node('c').position()).toEqual({ x: 200, y: 100 });
    return { ...opened, arrived };
  }

  it('a node somebody moves goes its own way, the others arrive at once, and undo takes back both in turn', async () => {
    const { page, flow, arrived, steps } = await travelling();
    flow.runtime.transactions.commit({ nodeChanges: [{ id: 'c', type: 'position', position: { x: 5, y: 5 } }] });
    expect(await arrived).toBe(true);
    await flow.settle();
    expect(places(page)).toEqual(['a 0,0', 'b 0,100', 'c 5,5']);
    expect(steps.map(({ meta }) => meta.label)).toEqual(['layout', undefined]);
    for (const { inverse } of [...steps].reverse()) flow.runtime.transactions.commit(inverse, { origin: 'history' });
    await flow.settle();
    expect(places(page)).toEqual(START);
  });

  it('a drag takes the node over', async () => {
    const { flow, arrived } = await travelling();
    await flow.node('c').drag({ x: 50, y: 0 });
    expect(await arrived).toBe(true);
    expect(flow.node('b').position()).toEqual({ x: 0, y: 100 });
    expect(flow.node('c').position()).toEqual({ x: 250, y: 100 });
  });

  it('a node that is removed does not come back', async () => {
    const { page, flow, arrived } = await travelling();
    flow.runtime.nodes.setNodes((nodes) => nodes.filter(({ id }) => id !== 'b'));
    expect(await arrived).toBe(true);
    await flow.settle();
    expect(places(page)).toEqual(['a 0,0', 'c 0,200']);
  });

  it('a selection, new data and a size from the browser disturb nobody', async () => {
    const { flow, arrived, steps } = await travelling();
    flow.runtime.transactions.commit({
      nodeChanges: [
        { id: 'c', type: 'select', selected: true },
        { id: 'c', type: 'data', data: { x: 1 } },
        { id: 'c', type: 'dimensions', dimensions: { width: 150, height: 41 } },
      ],
    });
    await flow.advance(80);
    expect(flow.node('c').position()).toEqual({ x: 25, y: 187.5 });
    await flow.advance(80);
    expect(await arrived).toBe(true);
    expect(steps.at(-1)?.meta.label).toBe('layout');
  });

  it('an array of the application does not disturb it either', async () => {
    const { page, flow, arrived } = await travelling();
    page.nodes.update((all) => all.map((node) => ({ ...node, data: { new: true } })));
    await flow.settle();
    await flow.advance(160);
    expect(await arrived).toBe(true);
    expect(places(page)).toEqual(COLUMN);
    expect(page.nodes().every(({ data }) => data['new'])).toBe(true);
  });

  it('cancel() sends the nodes back, without a transaction', async () => {
    const { page, flow, arrived, steps } = await travelling();
    page.layout.cancel();
    expect(await arrived).toBe(false);
    await flow.settle();
    expect(places(page)).toEqual(START);
    expect(steps).toEqual([]);
    page.layout.cancel();
  });

  it('undo of an earlier step sends them back first', async () => {
    const { page, flow, arrived, steps } = await travelling();
    flow.runtime.transactions.commit(
      { nodeChanges: [{ id: 'c', type: 'position', position: { x: 1, y: 1 } }] },
      { origin: 'history' },
    );
    expect(await arrived).toBe(false);
    await flow.settle();
    expect(places(page)).toEqual(['a 400,0', 'b 400,0', 'c 1,1']);
    expect(steps.map(({ meta }) => meta.origin)).toEqual(['history']);
  });

  it('another layout sends them on from where they are, all in one transaction', async () => {
    const { page, flow, arrived, steps, settle, engine } = await travelling();
    engine.gap = 200;
    const second = page.layout.run({ restart: true });
    await settle();
    expect(await arrived).toBe(false);
    expect(flow.node('c').position()).toEqual({ x: 200, y: 100 });
    await flow.advance(160);
    expect(flow.node('c').position()).toEqual({ x: 100, y: 250 });
    await flow.advance(160);
    expect(await second).toBe(true);
    expect(places(page)).toEqual(['a 0,0', 'b 0,200', 'c 0,400']);
    expect(steps).toHaveLength(1);
    flow.runtime.transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    expect(places(page)).toEqual(START);
  });

  it('nodes that arrive while the next layout is computed are not taken for moved ones', async () => {
    const { page, flow, settle, engine } = await travelling();
    engine.hold = true;
    engine.gap = 50;
    const second = page.layout.run({ restart: true, duration: 0 });
    await flow.advance(320);
    expect(places(page)).toEqual(COLUMN);
    engine.letGo();
    await settle();
    expect(await second).toBe(true);
    expect(places(page)).toEqual(['a 0,0', 'b 0,50', 'c 0,100']);
  });

  it('the end of the flow ends it where the nodes are', async () => {
    const { fixture, page, arrived } = await travelling();
    fixture.destroy();
    expect(await arrived).toBe(false);
    const x = page.nodes()[0]?.position.x ?? 0;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(400);
  });

  it('the end of the part that lays out puts them in their places', async () => {
    let arrived: Promise<boolean> | undefined;
    const engine = new Column();
    @Component({ selector: 'app-tidy', template: '' })
    class Tidy {
      readonly layout = injectAutoLayout({ engine, duration: 320 });
      constructor() {
        arrived = this.layout.run();
      }
    }
    @Component({
      imports: [Tidy, Wireloom],
      template: `<wire-loom [(nodes)]="nodes" [(edges)]="edges">
        @if (shown()) {
          <app-tidy />
        }
      </wire-loom>`,
      providers: [provideFlow()],
    })
    class Parts extends Page {
      readonly shown = signal(true);
    }
    const { flow, page, settle } = await open(Parts);
    await flow.advance(160);
    page.shown.set(false);
    await settle();
    expect(await arrived).toBe(true);
    expect(places(page)).toEqual(COLUMN);
  });
});

describe('auto', () => {
  const auto = { auto: true, duration: 320 };

  it('puts the first nodes in place at once, and lets them travel after a change', async () => {
    const { page, flow, engine, settle } = await open(Plain, auto);
    expect(places(page)).toEqual(COLUMN);
    page.nodes.update((all) => [{ id: 'z', position: { x: 0, y: -10 }, data: {} }, ...all]);
    await settle();
    expect(engine.asked).toHaveLength(2);
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
    await flow.advance(320);
    expect(engine.asked).toHaveLength(2);
    expect(
      places(page)
        .map((place) => place.split(',')[1])
        .sort(),
    ).toEqual(['0', '100', '200', '300']);
  });

  it('waits for the first nodes, also after all have gone', async () => {
    const { page, engine, settle } = await open(Plain, auto, ({ nodes }) => {
      nodes.set([]);
    });
    expect(engine.asked).toEqual([]);
    for (const id of ['one', 'two']) {
      page.nodes.set([
        { id, position: { x: 9, y: 9 }, data: {} },
        { id: 'other', position: { x: 9, y: 9 }, data: {} },
      ]);
      await settle();
      expect(places(page)).toEqual([`${id} 0,0`, 'other 0,100']);
      page.nodes.set([]);
      await settle();
    }
  });

  it('follows edges, sizes, parents and hidden nodes, and no move and no selection', async () => {
    const { page, flow, engine, settle } = await open(Plain, { ...auto, duration: 0 });
    const runs = async (change: () => void) => {
      const before = engine.asked.length;
      change();
      await settle();
      return engine.asked.length - before;
    };
    const { nodes, edges, transactions } = flow.runtime;
    expect(
      await runs(() => {
        page.edges.update((all) => [...all, { id: 'bc', source: 'b', target: 'c' }]);
      }),
    ).toBe(1);
    expect(
      await runs(() => {
        nodes.updateNode('a', { width: 300 });
      }),
    ).toBe(1);
    expect(
      await runs(() => {
        nodes.changeParent('b', 'a');
      }),
    ).toBe(2);
    expect(
      await runs(() => {
        nodes.updateNode('c', { hidden: true });
      }),
    ).toBe(1);
    expect(
      await runs(() => {
        nodes.updateNode('a', { position: { x: 50, y: 50 } });
      }),
    ).toBe(0);
    expect(
      await runs(() => {
        nodes.updateNode('a', { selected: true, data: { x: 1 } });
      }),
    ).toBe(0);
    expect(
      await runs(() => {
        edges.updateEdge('ab', { selected: true });
      }),
    ).toBe(0);
    expect(flow.node('a').position()).toEqual({ x: 50, y: 50 });
    const remove = { nodeChanges: [{ id: 'b', type: 'remove' as const }] };
    expect(await runs(() => transactions.commit(remove, { origin: 'remote' }))).toBe(0);
    expect(
      await runs(() => {
        nodes.addNodes({ id: 'b', position: { x: 0, y: 0 }, data: {} });
      }),
    ).toBe(1);
    expect(await runs(() => transactions.commit(remove, { origin: 'history' }))).toBe(0);
  });

  it('follows its options, and stops when it is switched off', async () => {
    const { page, engine, settle } = await open(Plain, { ...auto, duration: 0 });
    page.options.update((options) => ({ ...options, direction: 'LR' }));
    await settle();
    expect(engine.asked.map(({ direction }) => direction)).toEqual(['TB', 'LR']);
    page.options.update((options) => ({ ...options }));
    await settle();
    expect(engine.asked).toHaveLength(2);
    page.options.update((options) => ({ ...options, auto: false }));
    page.nodes.update((all) => all.slice(1));
    await settle();
    expect(engine.asked).toHaveLength(2);
    const other = new Column();
    page.options.update((options) => ({ ...options, auto: true, engine: other }));
    await settle();
    expect(other.asked).toHaveLength(1);
  });

  it('gives an error of the engine to the error handler', async () => {
    const handled = vi.spyOn(ErrorHandler.prototype, 'handleError').mockImplementation(() => undefined);
    const engine: LayoutEngine = { layout: () => Promise.reject(new Error('broken')) };
    await open(Plain, { ...auto, engine });
    const errors = handled.mock.calls.map(([error]) => (error as Error).message);
    handled.mockRestore();
    expect(errors).toEqual(['broken']);
  });
});

it('lays out a controlled flow, whose application applies the changes', async () => {
  @Component({
    imports: [Wireloom],
    providers: [provideFlow()],
    template: '<wire-loom controlled [nodes]="nodes()" [edges]="edges()" (nodeChanges)="apply($event)" />',
  })
  class Controlled extends Page {
    apply(changes: NodeChangeset) {
      this.nodes.update((nodes) => applyNodeChanges(nodes, changes));
    }
  }
  const { page, flow, settle } = await open(Controlled, { duration: 320 });
  const arrived = page.layout.run();
  await settle();
  await flow.advance(160);
  expect(flow.node('c').position()).toEqual({ x: 200, y: 100 });
  await flow.advance(160);
  expect(await arrived).toBe(true);
  expect(places(page)).toEqual(COLUMN);
});

it('refuses a place outside of a flow', () => {
  expect(() => TestBed.runInInjectionContext(() => injectAutoLayout({ engine: new Column() }))).toThrow();
});

it('does nothing on the server, and starts no worker', async () => {
  // The server render replaces the global `Node` of the page.
  const BrowserNode = globalThis.Node;
  const create = vi.fn();
  const results: Promise<boolean>[] = [];
  @Component({ selector: 'app-served', imports: [Wireloom], providers: [provideFlow()], template })
  class Served {
    readonly layout = injectAutoLayout({ engine: workerEngine(create), auto: true });
    readonly nodes = signal<Node[]>([
      { id: 'a', position: { x: 12, y: 34 }, width: 100, height: 40, data: { label: 'served' } },
    ]);
    readonly edges = signal<Edge[]>([]);
    constructor() {
      results.push(this.layout.run());
    }
  }
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(
        Served,
        { providers: [provideServerRendering(), { provide: APP_ID, useValue: 's' }] },
        context,
      ),
    { document: '<html><head></head><body><app-served></app-served></body></html>', url: '/' },
  );
  globalThis.Node = BrowserNode;
  expect(await Promise.all(results)).toEqual([false]);
  expect(create).not.toHaveBeenCalled();
  expect(html).toContain('translate(12px,34px)');
  expect(html).toContain('served');
});
