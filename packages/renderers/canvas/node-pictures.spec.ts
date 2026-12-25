import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/core';
import {
  FlowProvider,
  ManualClock,
  SpatialService,
  WlEdgeLayer,
  WlFlow,
  WlNodeView,
  WlViewport,
} from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { node, nodeSize, openPage, type CanvasPage } from './canvas-page.test-d';
import { fakeCanvas } from './fake-context.test-d';
import { provideCanvasEdgeLayer } from './public-api';

/** Twenty nodes in view at a zoom of 1 and twenty below them, with an edge, so that there is a canvas. */
const nodes = Array.from({ length: 40 }, (_, index) =>
  node(String(index), (index % 5) * 120, Math.floor(index / 5) * 100),
);
const edges: Edge[] = [{ id: 'e', type: 'straight', source: '0', target: '1' }];
const far = { x: 0, y: 0, zoom: 0.4 };
const near = { x: 0, y: 0, zoom: 1 };

async function open(prepare: (page: CanvasPage) => void = () => undefined, detail = {}) {
  const canvas = fakeCanvas();
  const opened = await openPage(
    (page) => {
      page.nodes.set(nodes);
      page.edges.set(edges);
      prepare(page);
    },
    provideCanvasEdgeLayer({ levelOfDetail: { below: 0.5, ...detail } }),
  );
  const { page, flow, root } = opened;
  const show = async (viewport: typeof far) => {
    page.viewport.set(viewport);
    await flow.settle();
  };
  /** What was drawn last. */
  const painted = async (act: () => unknown) => {
    const { context } = canvas;
    context.take();
    vi.spyOn(context, 'clearRect').mockImplementation(() => {
      context.take();
    });
    await act();
    await flow.advance(16);
    return context.take();
  };
  return {
    ...opened,
    painted,
    show,
    /** The nodes that have an element. */
    elements: () => [...root.querySelectorAll('.angular-flow__node')].map((one) => one.getAttribute('data-id')),
    select: async (...ids: string[]) => {
      page.nodes.update((all) => all.map((one) => ({ ...one, selected: ids.includes(one.id) })));
      await flow.settle();
    },
  };
}
const rects = (drawn: readonly { how: string; path: readonly string[] }[]) =>
  drawn.find(({ how }) => how === 'fill')?.path ?? [];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('below the zoom', () => {
  it('the elements of the nodes go, in one pass, and pictures are there at once', async () => {
    const { elements, painted, show } = await open();
    expect(elements()).toHaveLength(40);
    const drawn = await painted(() => show(far));
    expect(elements()).toEqual([]);
    expect(rects(drawn)).toHaveLength(40);
    expect(rects(drawn)[1]).toBe('R120,0,100,40');
    const labels = drawn.filter(({ how }) => how === 'text');
    expect(labels).toHaveLength(40);
    expect(labels[1]?.path).toEqual(['1170,20']);
  });

  it('nothing is read again for a pan, and only what can be seen is drawn', async () => {
    const { flow, painted, show } = await open();
    await show(far);
    const asked = vi.spyOn(flow.runtime.nodes, 'geometry');
    const drawn = await painted(() => show({ ...far, y: -220 }));
    expect(asked).not.toHaveBeenCalled();
    expect(rects(drawn)).toHaveLength(10);
  });

  it('a node that is moved, changed, hidden or deleted is drawn as it is now', async () => {
    const { flow, page, painted, show } = await open();
    await show(far);
    const drawn = (change: (all: Node[]) => Node[]) =>
      painted(async () => {
        page.nodes.update(change);
        await flow.settle();
      });
    const moved = await drawn((all) =>
      all.map((one) => (one.id === '1' ? { ...one, position: { x: 7, y: 8 }, data: { label: 'new' } } : one)),
    );
    expect(rects(moved)).toContain('R7,8,100,40');
    expect(moved.find(({ path }) => path[0]?.startsWith('new'))).toBeDefined();
    const hidden = await drawn((all) => all.map((one) => (one.id === '2' ? { ...one, hidden: true } : one)));
    expect(rects(hidden)).toHaveLength(39);
    const deleted = await drawn((all) => all.slice(0, 30));
    expect(rects(deleted)).toHaveLength(29);
  });

  it('an undo of a move shows the nodes where they were', async () => {
    const { flow, page, painted, show } = await open();
    await show(far);
    const before = page.nodes();
    const move = (to: Node[]) => async () => {
      page.nodes.set(to);
      await flow.settle();
    };
    const moved = await painted(move(before.map((one) => ({ ...one, position: { x: one.position.x, y: 500 } }))));
    expect(rects(moved)).not.toContain('R0,0,100,40');
    expect(rects(await painted(move(before)))).toContain('R0,0,100,40');
  });

  it('a selection of pictures is moved by its box, and deleted with a key', async () => {
    const { elements, flow, page, root, show } = await open((view) => {
      view.nodes.set(Array.from({ length: 120 }, (_, index) => node(String(index), (index % 12) * 110, index * 5)));
    });
    await show(far);
    await flow.marquee({ x: -30, y: -30 }, { x: 1400, y: 900 });
    expect(flow.runtime.selection.nodeIds()).toHaveLength(120);
    expect(elements()).toEqual([]);
    const box = root.querySelector('.angular-flow__nodesselection-rect');
    if (!box) throw new Error('No box.');
    flow.driver.drag({ x: 100, y: 100 }, { x: 140, y: 120 }, { on: box });
    await flow.settle();
    // The first of the four moves is the one that starts the drag.
    expect(page.nodes()[1]?.position).toEqual({ x: 110 + 75, y: 5 + 37.5 });
    expect(page.nodes()[119]?.position).toEqual({ x: 11 * 110 + 75, y: 595 + 37.5 });
    expect(elements()).toEqual([]);
    await flow.press('Backspace');
    expect(page.nodes()).toEqual([]);
  });

  it('a group is below the others and has no label', async () => {
    const { painted, show } = await open((page) => {
      page.nodes.set([
        node('0', 0, 0),
        node('1', 200, 0),
        node('group', 0, 100, { type: 'group', width: 300, height: 200 }),
        node('inner', 10, 10, { parentId: 'group' }),
      ]);
    });
    const drawn = await painted(() => show(far));
    const [group, others] = drawn.filter(({ how }) => how === 'fill');
    expect(group?.path).toHaveLength(1);
    expect(others?.path).toEqual(['R0,0,100,40', 'R200,0,100,40', 'R10,110,100,40']);
    expect(drawn.filter(({ how }) => how === 'text')).toHaveLength(3);
  });

  it('the text of the application is drawn, and none where nobody could read it', async () => {
    const { painted, show } = await open(undefined, {
      label: ({ id }: Node) => (id === '3' ? 'three' : undefined),
    });
    const texts = (drawn: Awaited<ReturnType<typeof painted>>) => drawn.filter(({ how }) => how === 'text');
    const drawn = await painted(() => show(far));
    expect(texts(drawn).map(({ path }) => path[0])).toEqual(['three410,20']);
    expect(texts(await painted(() => show({ ...far, zoom: 0.24 })))).toEqual([]);
  });

  it('a label that is no text is not drawn', async () => {
    const { painted, show } = await open((page) => {
      page.nodes.set([node('0', 0, 0, { data: { label: 5 } }), node('1', 200, 0, { data: {} })]);
    });
    const drawn = await painted(() => show(far));
    expect(rects(drawn)).toHaveLength(2);
    expect(drawn.some(({ how }) => how === 'text')).toBe(false);
  });
});

describe('above the zoom', () => {
  it('the elements in view come back eight in a frame, and each takes the place of its picture', async () => {
    const { elements, flow, painted, show } = await open();
    await show(far);
    const drawn = await painted(() => show({ ...near, y: -400 }));
    // What can be seen now are the last twenty.
    const first = elements();
    expect(first).toHaveLength(8);
    expect(first.every((id) => Number(id) >= 20)).toBe(true);
    expect(rects(drawn)).toHaveLength(12);
    await flow.advance(16);
    expect(elements()).toHaveLength(16);
    // Another part comes into view before the rest is there.
    await show(near);
    const counts = [];
    for (let frame = 0; frame < 3; frame++) {
      await flow.advance(16);
      counts.push(elements().filter((id) => Number(id) < 20).length);
    }
    expect(counts).toEqual([8, 16, 20]);
  });

  it('the others come when nothing has moved for a moment', async () => {
    const { elements, flow, painted, show } = await open();
    await show(far);
    await show(near);
    await flow.advance(48);
    expect(elements()).toHaveLength(20);
    for (let step = 1; step < 6; step++) {
      await show({ ...near, x: -step });
      await flow.advance(16);
      expect(elements()).toHaveLength(20);
    }
    await flow.advance(80);
    expect(elements()).toEqual(nodes.map(({ id }) => id));
    expect(rects(await painted(() => show(near)))).toEqual([]);
  });

  it('a flow that ends in the middle of it asks for nothing any more', async () => {
    const { fixture, flow, show } = await open();
    const { clock } = flow.runtime;
    await show(far);
    await show(near);
    await flow.advance(16);
    fixture.destroy();
    expect(clock instanceof ManualClock && clock.scheduled).toBe(0);
  });

  it('they go again when the zoom does, and come back once', async () => {
    const { elements, flow, show } = await open();
    await show(far);
    await show(near);
    await flow.advance(16);
    await show(far);
    expect(elements()).toEqual([]);
    await flow.advance(96);
    expect(elements()).toEqual([]);
    await show(near);
    await flow.advance(16);
    expect(elements()).toHaveLength(8);
  });

  it('only what is in view comes back with onlyRenderVisibleElements', async () => {
    const { elements, flow, show } = await open();
    flow.runtime.options.connect({ onlyRenderVisibleElements: signal(true) });
    await show(far);
    expect(elements()).toEqual([]);
    await show(near);
    await flow.advance(100);
    expect(elements()).toHaveLength(20);
    await show({ ...near, y: -400 });
    expect(elements()).toHaveLength(20);
  });

  it('all elements are there, and to be seen, while something else says which nodes get one', async () => {
    const { elements, flow, painted, root, show } = await open();
    const { nodeFilter } = flow.runtime.spatial;
    await show(far);
    const own = nodeFilter();
    const drawn = await painted(async () => {
      nodeFilter.set((ids) => ids());
      await flow.settle();
    });
    expect(rects(drawn)).toEqual([]);
    // It changes while its element is there.
    flow.runtime.nodes.updateNode('1', { data: { label: 'another' } });
    await flow.advance(32);
    expect(elements()).toHaveLength(nodes.length);
    expect(root.querySelectorAll('.angular-flow__node[style*="visibility: hidden"]')).toHaveLength(0);
    const again = await painted(async () => {
      nodeFilter.set(own);
      await flow.settle();
    });
    expect(elements()).toEqual([]);
    expect(again.some(({ how, path }) => how === 'text' && path[0]?.startsWith('another'))).toBe(true);
  });

  it('nothing changes in the state of the nodes', async () => {
    const { flow, page, show } = await open();
    const before = page.nodes();
    const facts = () => nodes.map(({ id }) => [flow.runtime.nodes.geometry(id), flow.runtime.nodes.handles(id)]);
    const known = facts();
    await show(far);
    await show(near);
    await flow.advance(200);
    expect(page.nodes()).toBe(before);
    expect(facts().every((fact, index) => fact.every((part, at) => part === known[index]?.[at]))).toBe(true);
  });
});

describe('a node keeps its element', () => {
  it('while it is selected, up to a hundred of them, and more are pictures with a wide border', async () => {
    const many = Array.from({ length: 101 }, (_, index) => node(String(index), index * 5, 0));
    const { elements, painted, select, show } = await open((page) => {
      page.nodes.set(many);
    });
    await show(far);
    await select('3', '5');
    expect(elements()).toEqual(['3', '5']);
    const ids = many.map(({ id }) => id);
    await select(...ids.slice(1));
    expect(elements()).toHaveLength(100);
    const drawn = await painted(() => select(...ids));
    expect(elements()).toEqual([]);
    const strokes = drawn.filter(({ how }) => how === 'stroke');
    expect(strokes.at(-1)?.path).toHaveLength(101);
    expect(strokes.at(-1)?.width).toBeCloseTo(3.75);
  });

  it('while the rectangle of a selection grows it does not come yet', async () => {
    const { elements, flow, show } = await open();
    await show(far);
    flow.driver.keyDown('Shift');
    flow.driver.down({ x: 230, y: 90 });
    flow.driver.move({ x: 130, y: 30 });
    await flow.settle();
    expect(flow.runtime.selection.nodeIds().length).toBeGreaterThan(0);
    expect(elements()).toEqual([]);
    flow.driver.up();
    flow.driver.keyUp('Shift');
    await flow.settle();
    expect(elements()).toEqual(flow.runtime.selection.nodeIds());
  });

  it('while it has the focus, also when the window has not', async () => {
    const { elements, flow, root, show } = await open();
    const element = root.querySelector<HTMLElement>('[data-id="7"]');
    element?.focus();
    await show(far);
    expect(elements()).toEqual(['7']);
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    element?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
    await flow.settle();
    expect(elements()).toEqual(['7']);
    hasFocus.mockRestore();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    element?.blur();
    await flow.settle();
    expect(elements()).toEqual([]);
  });

  it('while it is dragged, and all others wait with it', async () => {
    const { elements, flow, page, show } = await open((view) => {
      view.selectable.set(false);
    });
    const at = { x: 50, y: 20 };
    flow.driver.down(at, { on: flow.node('0').element });
    flow.driver.move({ x: 80, y: 20 });
    await flow.settle();
    expect(flow.runtime.interaction.dragging()).toBe(true);
    await show(far);
    expect(elements()).toHaveLength(40);
    flow.driver.up();
    await flow.settle();
    expect(page.nodes()[0]?.position.x).toBeGreaterThan(0);
    expect(elements()).not.toContain('1');
  });

  it('until it has been measured', async () => {
    const { elements, flow, page, show } = await open();
    await show(far);
    const observe = vi.spyOn(flow.runtime.measurer, 'observeNode');
    page.nodes.update((all) => [...all, node('new', 0, 0)]);
    await flow.settle();
    await flow.advance(32);
    expect(observe.mock.calls.map(([id]) => id)).toEqual(['new']);
    expect(flow.runtime.nodes.measured('new')).toEqual(nodeSize);
    expect(elements()).toEqual([]);
  });

  it('while a connection begins at it or comes near it', async () => {
    const { elements, flow, page, select, show } = await open();
    await show(far);
    await select('0');
    const start = flow.node('0').handle('source');
    const from = start.position();
    flow.driver.down(toScreen(from), { on: start.element });
    flow.driver.move(toScreen({ x: from.x + 40, y: from.y + 60 }), { on: undefined });
    await flow.settle();
    await select();
    expect(elements()).toContain('0');
    // The target handle of the node 6 is at 170, 100.
    flow.driver.move(toScreen({ x: 170, y: 130 }));
    await flow.settle();
    expect(elements()).toContain('6');
    flow.driver.move(toScreen({ x: 170, y: 102 }));
    await flow.settle();
    flow.driver.up();
    await flow.settle();
    expect(page.edges().map(({ source, target }) => [source, target])).toContainEqual(['0', '6']);
    expect(elements()).toEqual([]);
  });

  const toScreen = ({ x, y }: { x: number; y: number }) => ({ x: x * far.zoom, y: y * far.zoom });
});

describe('without a canvas', () => {
  it('all elements are back at once when the browser takes it away, and none goes any more', async () => {
    const { canvas, elements, flow, page, show } = await open();
    await show(far);
    page.edges.set([]);
    await flow.settle();
    expect(elements()).toEqual([]);
    canvas()?.dispatchEvent(new Event('webglcontextlost'));
    await flow.settle();
    expect(canvas()).toBeNull();
    expect(elements()).toHaveLength(40);
    await show(near);
    await show(far);
    expect(elements()).toHaveLength(40);
  });
});

describe('a node that is rendered without asking which ones to render', () => {
  @Component({
    selector: 'svg[appLines]',
    hostDirectives: [WlEdgeLayer],
    template: '',
    encapsulation: ViewEncapsulation.None,
  })
  class Lines {
    constructor() {
      inject(WlEdgeLayer).offer(inject(SpatialService).visibleEdgeIds);
    }
  }

  @Component({
    selector: 'app-headless',
    imports: [FlowProvider, Lines, WlFlow, WlNodeView, WlViewport],
    template: `<wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow [(viewport)]="viewport">
        <div wlViewport>
          <svg appLines></svg>
          @for (one of nodes; track one.id) {
            <section wlNodeView [id]="one.id"></section>
          }
        </div>
      </div>
    </wl-flow-provider>`,
    encapsulation: ViewEncapsulation.None,
  })
  class Headless {
    readonly nodes = nodes;
    readonly edges = edges;
    readonly viewport = signal(near);
  }

  it('is hidden while it is a picture', async () => {
    fakeCanvas();
    TestBed.configureTestingModule({
      providers: [
        provideWireloomTesting({ nodeSize, containerSize: { width: 600, height: 400 } }),
        provideCanvasEdgeLayer({ levelOfDetail: { below: 0.5 } }),
      ],
    });
    const fixture = TestBed.createComponent(Headless);
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    const hidden = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('section')].filter(
        ({ style }) => style.visibility === 'hidden',
      ).length;
    expect(hidden()).toBe(0);
    fixture.componentInstance.viewport.set(far);
    await flow.settle();
    expect(hidden()).toBe(40);
    flow.runtime.nodes.updateNode('3', { position: { x: 1, y: 1 } });
    await flow.settle();
    expect(hidden()).toBe(40);
    fixture.componentInstance.viewport.set(near);
    await flow.advance(200);
    expect(hidden()).toBe(0);
  });
});
