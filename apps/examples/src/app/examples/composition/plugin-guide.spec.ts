// The samples of docs/guides/plugins/writing-a-plugin.md, used as an application would, against the built packages.
import { Component, Directive, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FlowProvider,
  Wireloom,
  provideWireloom,
  type CommittedTransaction,
  type Edge,
  type FlowDocument,
  type Node,
} from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { withAlignment } from '../../../../../docs/src/samples/plugins/align';
import { withAutosave } from '../../../../../docs/src/samples/plugins/autosave';
import { CanvasEdges } from '../../../../../docs/src/samples/plugins/canvas-lines';
import { withCountedIndex } from '../../../../../docs/src/samples/plugins/counted-index';
import { Detours } from '../../../../../docs/src/samples/plugins/detour';
import { DrawNodes } from '../../../../../docs/src/samples/plugins/draw-node';
import { History } from '../../../../../docs/src/samples/plugins/history';
import { Locked } from '../../../../../docs/src/samples/plugins/locks';
import { SelectionFrame } from '../../../../../docs/src/samples/plugins/selection-frame';
import { SnapLeft } from '../../../../../docs/src/samples/plugins/snap';

const bound = '[(nodes)]="nodes" [(edges)]="edges"';

@Directive()
abstract class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'b', position: { x: 300, y: 100 }, data: {} },
    { id: 'c', position: { x: 600, y: 200 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}

@Component({ imports: [Wireloom], template: `<wire-loom ${bound} />` })
class Plain extends Page {}

async function open<T extends Page>(type: Type<T>, providers: Provider[] = []) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...providers] });
  const fixture = TestBed.createComponent(type);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const steps: CommittedTransaction[] = [];
  flow.runtime.events.on('transaction', (step) => steps.push(step));
  return { flow, page: fixture.componentInstance, root: fixture.nativeElement as HTMLElement, steps };
}

const places = (page: Page) => page.nodes().map(({ position }) => [position.x, position.y]);

describe('the history of the guide', () => {
  @Component({ imports: [History, Wireloom], template: `<wire-loom appHistory ${bound} />` })
  class OnFlow extends Page {}
  @Component({
    imports: [FlowProvider, History, Wireloom],
    template: `<wl-flow-provider><wire-loom appHistory ${bound} /></wl-flow-provider>`,
  })
  class InProvider extends Page {}

  it.each([OnFlow, InProvider])('takes back a drag, a connection and a deletion, step by step', async (type) => {
    const { flow, page } = await open(type);
    const { commands } = flow.runtime;
    const state = () => ({
      nodes: page.nodes().map(({ id, position }) => ({ id, position })),
      edges: page.edges().map(({ id }) => id),
    });
    expect(commands.canExecute('history.undo')()).toBe(false);
    const states = [state()];
    await flow.node('a').drag({ x: 40, y: 30 });
    states.push(state());
    await flow.connect({ source: 'b', target: 'c' });
    states.push(state());
    await flow.node('b').click();
    await flow.press('Backspace');
    states.push(state());
    expect(states[3]?.nodes).toHaveLength(2);
    expect(states[3]?.edges).toHaveLength(0);

    for (const expected of [states[2], states[1], states[0]]) {
      await flow.press('Control+z');
      expect(state()).toEqual(expected);
    }
    expect(commands.canExecute('history.undo')()).toBe(false);
    for (const expected of states.slice(1)) {
      await flow.press('Control+Shift+z');
      expect(state()).toEqual(expected);
    }
    expect(commands.canExecute('history.redo')()).toBe(false);
  });

  it('forgets what was taken back when something new happens', async () => {
    const { flow } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    await flow.press('Control+z');
    expect(flow.runtime.commands.canExecute('history.redo')()).toBe(true);
    await flow.node('b').drag({ x: 40, y: 0 });
    expect(flow.runtime.commands.canExecute('history.redo')()).toBe(false);
  });
});

it('the autosave saves once, half a second after the last change', async () => {
  const saved: FlowDocument[] = [];
  const { flow } = await open(Plain, [provideWireloom(withAutosave((document) => saved.push(document)))]);
  await flow.advance(1000);
  saved.length = 0;
  await flow.node('a').drag({ x: 10, y: 0 });
  await flow.advance(400);
  await flow.node('a').drag({ x: 10, y: 0 });
  await flow.advance(400);
  expect(saved).toHaveLength(0);
  await flow.advance(200);
  expect(saved.map(({ nodes }) => nodes[0]?.position.x)).toEqual([20]);
});

it('the alignment runs on a key and from code, as one step', async () => {
  const { flow, page, steps } = await open(Plain, [provideWireloom(withAlignment())]);
  await flow.runtime.commands.execute('selection.selectAll');
  steps.length = 0;
  await flow.press('Shift+l');
  expect(places(page)).toEqual([
    [0, 0],
    [0, 100],
    [0, 200],
  ]);
  expect(steps.map(({ meta }) => meta.label)).toEqual(['align']);
  expect(await flow.runtime.commands.execute('nodes.align', { side: 'top' })).toEqual({ moved: 3 });
});

it('the gesture draws a node in one step while it is on, and leaves nothing when it is cancelled', async () => {
  @Component({ imports: [DrawNodes, Wireloom], template: `<wire-loom [appDrawNodes]="on()" ${bound} />` })
  class Drawing extends Page {
    readonly on = signal(true);
  }
  const { flow, page, steps } = await open(Drawing);
  flow.driver.drag({ x: 100, y: 300 }, { x: 180, y: 350 });
  await flow.settle();
  expect(page.nodes().at(-1)).toMatchObject({ position: { x: 100, y: 300 }, width: 80, height: 50 });
  expect(steps.filter(({ meta }) => meta.gesture === 'draw-node')).toHaveLength(1);
  expect(flow.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });

  flow.driver.down({ x: 100, y: 400 });
  flow.driver.move({ x: 180, y: 450 });
  flow.driver.cancel();
  await flow.settle();
  expect(page.nodes()).toHaveLength(4);

  page.on.set(false);
  await flow.settle();
  flow.driver.drag({ x: 100, y: 400 }, { x: 180, y: 450 });
  await flow.settle();
  expect(page.nodes()).toHaveLength(4);
});

it('the locks keep a node where it is, unconnected and undeleted', async () => {
  @Component({ imports: [Locked, Wireloom], template: `<wire-loom [appLocked]="['c']" ${bound} />` })
  class Locking extends Page {}
  const { flow, page } = await open(Locking);
  await flow.node('c').drag({ x: 50, y: 0 });
  await flow.node('a').drag({ x: 50, y: 0 });
  expect(places(page)).toEqual([
    [50, 0],
    [300, 100],
    [600, 200],
  ]);
  await flow.connect({ source: 'b', target: 'c' });
  expect(page.edges()).toHaveLength(1);
  await flow.runtime.commands.execute('selection.selectAll');
  await flow.press('Backspace');
  expect(page.nodes().map(({ id }) => id)).toEqual(['c']);
});

describe('what a directive provides', () => {
  @Component({ imports: [SnapLeft, Wireloom], template: `<wire-loom appSnapLeft ${bound} />` })
  class OnFlow extends Page {}
  @Component({
    imports: [FlowProvider, SnapLeft, Wireloom],
    template: `<wl-flow-provider appSnapLeft><wire-loom ${bound} /></wl-flow-provider>`,
  })
  class OnProvider extends Page {}

  it.each([OnFlow, OnProvider])('snaps a dragged node to the left side of another one', async (type) => {
    const { flow } = await open(type);
    await flow.node('a').dragTo({ x: 296, y: 0 });
    expect(flow.node('a').position()).toEqual({ x: 300, y: 0 });
    await flow.node('a').dragTo({ x: 280, y: 0 });
    expect(flow.node('a').position()).toEqual({ x: 280, y: 0 });
  });
});

it('the detour is drawn, hit and taken back with the step that made it', async () => {
  @Component({ imports: [Detours, Wireloom], template: `<wire-loom appDetours ${bound} />` })
  class Detouring extends Page {}
  const { flow, page, root, steps } = await open(Detouring);
  page.edges.update((edges) => edges.map((edge) => ({ ...edge, type: 'detour' })));
  await flow.settle();
  steps.length = 0;
  await flow.node('a').dragTo({ x: 100, y: 0 });
  expect(root.querySelector('.angular-flow__edge-path')?.getAttribute('d')).toContain('L270,60');
  expect(flow.runtime.spatial.edgesAt({ x: 270, y: 40 }, 1)).toEqual(['ab']);
  expect(steps).toHaveLength(1);
  flow.runtime.transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
  await flow.settle();
  expect(places(page)[0]).toEqual([0, 0]);
});

it('the frame is in the viewport around two selected nodes', async () => {
  @Component({ imports: [SelectionFrame, Wireloom], template: `<wire-loom appSelectionFrame ${bound} />` })
  class Framed extends Page {}
  const { flow, page, root } = await open(Framed);
  const frame = () => root.querySelector<HTMLElement>('.angular-flow__viewport [aria-hidden][style*="dashed"]');
  expect(frame()).toBeNull();
  page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id !== 'c' })));
  await flow.settle();
  expect(frame()?.style.width).toBe('450px');
  expect(frame()?.style.height).toBe('140px');
});

it('the canvas takes the plain edges and leaves the others to SVG', async () => {
  const lines: number[][] = [];
  const context = {
    setTransform: () => undefined,
    clearRect: () => undefined,
    beginPath: () => undefined,
    moveTo: (...point: number[]) => lines.push(point),
    bezierCurveTo: () => undefined,
    stroke: () => undefined,
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  @Component({ imports: [CanvasEdges, Wireloom], template: `<wire-loom appCanvasLines ${bound} />` })
  class OnCanvas extends Page {}
  const { flow, page, root } = await open(OnCanvas);
  page.edges.update((edges) => [...edges, { id: 'bc', source: 'b', target: 'c', label: 'text' }]);
  await flow.settle();
  await flow.advance(50);
  expect(lines).toContainEqual([75, 43]);
  expect(root.querySelectorAll('.angular-flow__edge-path')).toHaveLength(1);
  vi.restoreAllMocks();
});

it('the index answers the flow', async () => {
  let searched = 0;
  const { flow } = await open(Plain, [provideWireloom(withCountedIndex(() => searched++))]);
  expect(flow.runtime.spatial.nodesIn({ x: 290, y: 90, width: 200, height: 100 })).toEqual(['b']);
  expect(searched).toBeGreaterThan(0);
});
