// Fit view in a flow with the real states. There is no layout here, so a test says what was measured.
import { Component, InjectionToken, inject, signal } from '@angular/core';
import { fitViewport, type FitViewOptions, type InternalNode, type Node, type Viewport } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import { provideWireloom, withClock } from '../config';
import { FitViewController, NodesState, ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { ShownNodes, change } from '../node/shown-nodes.test-d';
import { FlowProvider } from '../scope/flow-provider';
import { render, renderOnServer, testNode } from '../testing-internal';
import { WlViewport } from '../viewport';

let clock: ManualClock;
let parts: { nodes: NodesState; viewport: ViewportState; controller: FitViewController };
const providers = () => [provideWireloom(withClock(clock))];

beforeEach(() => {
  clock = new ManualClock();
});

@Component({ selector: 'app-parts', template: '' })
class Parts {
  constructor() {
    parts = { nodes: inject(NodesState), viewport: inject(ViewportState), controller: inject(FitViewController) };
  }
}

/** Without a size, as most nodes are written. */
const bare = (id: string, x: number, y: number, fields: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: {},
  ...fields,
});

@Component({
  selector: 'app-page',
  imports: [Parts, ShownNodes, WlFlow, WlViewport],
  template: `
    <div
      wlFlow
      [(appNodes)]="nodes"
      [fitView]="fitView()"
      [fitViewOptions]="options()"
      [controlled]="controlled()"
      [viewport]="viewport()"
      (viewportChange)="changes.push($event); accept() && viewport.set($event)"
      (moveStart)="starts.push($event.viewport)"
      [width]="width()"
      height="600"
    >
      <main wlViewport></main>
      <app-parts />
    </div>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([bare('a', 0, 0), bare('b', 900, 700)]);
  readonly fitView = signal(true);
  readonly options = signal<FitViewOptions>({});
  readonly controlled = signal(false);
  readonly accept = signal(true);
  readonly viewport = signal<Viewport | undefined>(undefined);
  readonly width = signal<number | undefined>(800);
  readonly changes: Viewport[] = [];
  readonly starts: Viewport[] = [];
}

const size = { width: 100, height: 40 };
const measure = (...ids: string[]): void => {
  parts.nodes.setMeasurements(ids.map((id) => ({ id, dimensions: size })));
};
/** What the kernel makes of the nodes as they are now. */
const expected = (options: FitViewOptions = {}, nodes: ReadonlyMap<string, InternalNode> = parts.nodes.lookup()) =>
  fitViewport(nodes, { size: { width: 800, height: 600 }, minZoom: 0.5, maxZoom: 2 }, options);
/** What an element shows, without the last digits: the DOM rounds them. */
const shownBy = (element: HTMLElement): number[] =>
  [...element.style.transform.matchAll(/-?[\d.]+/g)].map(([value]) => Number(Number(value).toFixed(6)));
const rounded = (viewport: Viewport | null): number[] =>
  viewport ? [viewport.x, viewport.y, viewport.zoom].map((value) => Number(value.toFixed(6))) : [];

/** A page without the first fit, with everything measured. */
async function measured() {
  const page = await render(Page, providers());
  page.component.fitView.set(false);
  await page.fixture.whenStable();
  measure('a', 'b');
  await page.fixture.whenStable();
  return page;
}
function watch(promise: Promise<boolean>): { result: boolean | undefined } {
  const seen: { result: boolean | undefined } = { result: undefined };
  void promise.then((result) => {
    seen.result = result;
  });
  return seen;
}

describe('the first fit (US-160-01)', () => {
  it('waits until all nodes are measured, and runs once', async () => {
    const { component, fixture, element } = await render(Page, providers());
    const { viewport, controller } = parts;
    expect([viewport.viewport(), viewport.initialized(), controller.pending()]).toEqual([
      { x: 0, y: 0, zoom: 1 },
      false,
      true,
    ]);
    measure('a');
    await fixture.whenStable();
    expect(viewport.initialized()).toBe(false);
    measure('b');
    await fixture.whenStable();
    const target = expected();
    // By hand: 1000 by 740, with 5% of the container free on each side.
    expect(target?.zoom).toBeCloseTo(0.72, 10);
    expect(viewport.viewport()).toEqual(target);
    expect(shownBy(element('main'))).toEqual(rounded(target));
    expect([viewport.initialized(), controller.pending()]).toEqual([true, false]);
    expect(component.changes).toEqual([target]);

    component.nodes.update((nodes) => [...nodes, bare('c', 5000, 5000)]);
    await fixture.whenStable();
    measure('c');
    await fixture.whenStable();
    expect(viewport.viewport()).toEqual(target);
  });

  it.each<FitViewOptions>([
    { padding: 40 },
    { padding: '10%' },
    { padding: { top: '100px', x: 0.5, bottom: '5%' } },
    { maxZoom: 0.6 },
    { minZoom: 0.9 },
    { nodes: [{ id: 'b' }] },
    { includeHiddenNodes: true },
  ])('takes the options of upstream: %j', async (options) => {
    const { component, fixture } = await render(Page, providers());
    component.options.set(options);
    component.nodes.update((nodes) => [...nodes, testNode('hidden', -900, 0, { hidden: true })]);
    await fixture.whenStable();
    measure('a', 'b');
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(expected(options));
    expect(parts.viewport.viewport()).not.toEqual(expected());
  });

  it('is animated with a duration, and the flow is ready meanwhile', async () => {
    const { component, fixture } = await render(Page, providers());
    component.options.set({ duration: 160, ease: (t) => t, interpolate: 'linear' });
    await fixture.whenStable();
    measure('a', 'b');
    await fixture.whenStable();
    expect(parts.viewport.initialized()).toBe(true);
    clock.advance(80);
    const { zoom } = parts.viewport.viewport();
    expect(zoom).toBeLessThan(1);
    expect(zoom).toBeGreaterThan(expected()?.zoom ?? 1);
    clock.advance(80);
    expect(parts.viewport.viewport()).toEqual(expected());
  });

  it('waits for nodes that are loaded later, and for the size of the container', async () => {
    const { component, fixture } = await render(Page, providers());
    component.nodes.set([]);
    component.width.set(undefined);
    parts.viewport.setSize({ width: 0, height: 0 });
    await fixture.whenStable();
    component.nodes.set([bare('c', 300, 300)]);
    await fixture.whenStable();
    measure('c');
    await fixture.whenStable();
    expect(parts.controller.pending()).toBe(true);
    parts.viewport.setSize({ width: 800, height: 600 });
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(expected());
  });

  it('is only proposed in a controlled flow with a bound viewport', async () => {
    const { component, fixture } = await render(Page, providers());
    const bound = { x: 1, y: 2, zoom: 1 };
    component.controlled.set(true);
    component.accept.set(false);
    component.viewport.set(bound);
    await fixture.whenStable();
    measure('a', 'b');
    await fixture.whenStable();
    expect(component.changes).toEqual([expected()]);
    expect(parts.viewport.viewport()).toEqual(bound);
    expect(parts.viewport.initialized()).toBe(true);
  });

  it('is done anew for the next flow of a provider', async () => {
    @Component({
      imports: [FlowProvider, Parts, WlFlow],
      template: `
        <wl-flow-provider [initialNodes]="nodes">
          <app-parts />
          @if (shown()) {
            <div wlFlow fitView width="800" height="600"></div>
          }
        </wl-flow-provider>
      `,
    })
    class OneAfterTheOther {
      readonly nodes = [bare('a', 50, 50)];
      readonly shown = signal(true);
    }
    const { component, fixture } = await render(OneAfterTheOther, providers());
    measure('a');
    await fixture.whenStable();
    expect(parts.viewport.initialized()).toBe(true);
    const animated = watch(parts.controller.fitView({ duration: 100 }));
    component.shown.set(false);
    await fixture.whenStable();
    expect(animated.result).toBe(false);
    expect(parts.controller.pending()).toBe(false);
    component.shown.set(true);
    await fixture.whenStable();
    expect(parts.controller.pending()).toBe(true);
  });
});

describe('declared sizes (US-160-03)', () => {
  const sized = [testNode('a', 0, 0), testNode('b', 900, 700)];

  it('fit the flow before anything is measured, and the measured ones settle it', async () => {
    const { component, fixture, element } = await render(Page, providers());
    component.nodes.set(sized);
    await fixture.whenStable();
    const target = expected({ includeHiddenNodes: true });
    expect(parts.viewport.viewport()).toEqual(target);
    expect(shownBy(element('main'))).toEqual(rounded(target));
    expect(component.changes).toEqual([]);
    expect(parts.viewport.initialized()).toBe(false);

    measure('a', 'b');
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(target);
    // It has not moved, but now the application hears where it is.
    expect(component.changes).toEqual([target]);
    expect(component.viewport()).toEqual(target);
    component.nodes.update(change('b', { position: { x: 0, y: 0 } }));
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(target);
  });

  it('give way to a move of the program', async () => {
    const { component, fixture } = await render(Page, providers());
    component.nodes.set(sized);
    await fixture.whenStable();
    const next = { x: 3, y: 4, zoom: 1 };
    await parts.viewport.setViewport(next);
    expect(parts.viewport.viewport()).toEqual(next);
    // As a click on the controls from before the hydration, which is repeated before anything is measured.
    measure('a', 'b');
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(next);
    expect(parts.viewport.initialized()).toBe(true);
  });

  const SERVED = new InjectionToken<{ readonly nodes: readonly Node[]; readonly viewport?: Viewport }>(
    'what is served',
  );
  @Component({
    selector: 'app-server',
    imports: [Parts, ShownNodes, WlFlow, WlViewport],
    template: `
      <div
        wlFlow
        [appNodes]="served.nodes"
        fitView
        [fitViewOptions]="{ padding: 0 }"
        [defaultViewport]="{ x: 7, y: 8, zoom: 1 }"
        [viewport]="served.viewport"
        width="800"
        height="600"
        (moveStart)="moved()"
      >
        <main wlViewport></main>
        <app-parts />
      </div>
    `,
  })
  class Served {
    protected readonly served = inject(SERVED);
    protected moved(): void {
      throw new Error('Nothing moves on the server.');
    }
  }
  const serve = (nodes: readonly Node[], viewport?: Viewport) =>
    renderOnServer(Served, [
      ...providers(),
      { provide: SERVED, useValue: { nodes, ...(viewport ? { viewport } : {}) } },
    ]);

  it('are fitted in the HTML of the server, and nothing is scheduled', async () => {
    // 1000 by 740 in 800 by 600.
    const fitted = /translate\(0px, 4px\) scale\(0\.8\)/;
    expect(await serve(sized)).toMatch(fitted);
    expect(await serve(sized, { x: 1, y: 1, zoom: 1 })).toMatch(fitted);
    expect(await serve([...sized, bare('hidden', -999, 0, { hidden: true })])).toMatch(fitted);
    expect(await parts.controller.fitView()).toBe(false);
    expect(clock.scheduled).toBe(0);
  });

  it('are all needed for that: otherwise the server shows the default viewport', async () => {
    expect(await serve([testNode('a', 0, 0), bare('b', 900, 700)])).toMatch(/translate\(7px, 8px\) scale\(1\)/);
  });
});

describe('fitView() (US-160-02)', () => {
  it('fits at once and says so after the next render', async () => {
    const { fixture } = await measured();
    const fit = watch(parts.controller.fitView({ padding: 10 }));
    expect(parts.viewport.viewport()).toEqual(expected({ padding: 10 }));
    await fixture.whenStable();
    expect(fit.result).toBe(true);
    expect(parts.controller.pending()).toBe(false);
  });

  it('resolves with true at the end of its transition', async () => {
    const { fixture } = await measured();
    const fit = watch(parts.controller.fitView({ duration: 160 }));
    await fixture.whenStable();
    clock.advance(150);
    await fixture.whenStable();
    expect(fit.result).toBeUndefined();
    clock.advance(10);
    await fixture.whenStable();
    expect(fit.result).toBe(true);
    expect(parts.viewport.viewport()).toEqual(expected());
  });

  it.each<[string, () => void]>([
    ['another change of the viewport', () => void parts.viewport.setViewport({ x: 1, y: 1, zoom: 1 })],
    [
      'a gesture',
      () => {
        parts.viewport.beginMovement(null).update({ x: 1, y: 1, zoom: 1 }, null);
      },
    ],
  ])('resolves with false when %s interrupts it, and does not run again', async (_, interrupt) => {
    const { component, fixture } = await measured();
    const fit = watch(parts.controller.fitView({ duration: 160 }));
    await fixture.whenStable();
    clock.advance(80);
    interrupt();
    await fixture.whenStable();
    expect(fit.result).toBe(false);
    component.nodes.update(change('b', { position: { x: 0, y: 90 } }));
    measure('a', 'b');
    await fixture.whenStable();
    clock.advance(500);
    expect(parts.viewport.viewport()).toEqual({ x: 1, y: 1, zoom: 1 });
  });

  it('shares one promise between calls that overlap, with the answer of the last fit', async () => {
    const { fixture } = await measured();
    const first = parts.controller.fitView({ duration: 160 });
    await fixture.whenStable();
    clock.advance(80);
    const second = parts.controller.fitView({ nodes: [{ id: 'b' }], duration: 160 });
    expect(second).toBe(first);
    const fit = watch(first);
    await fixture.whenStable();
    clock.advance(150);
    await fixture.whenStable();
    expect(fit.result).toBeUndefined();
    clock.advance(16);
    await fixture.whenStable();
    expect(fit.result).toBe(true);
    expect(parts.viewport.viewport()).toEqual(expected({ nodes: [{ id: 'b' }] }));
    expect(parts.controller.fitView()).not.toBe(first);
  });

  it('waits until the nodes it needs are measured', async () => {
    const { fixture } = await render(Page, providers());
    const all = watch(parts.controller.fitView());
    const one = { nodes: [{ id: 'b' }] };
    // A newer request replaces the one that waits.
    const fit = watch(parts.controller.fitView(one));
    await fixture.whenStable();
    expect([fit.result, parts.controller.pending()]).toEqual([undefined, true]);
    measure('b');
    await fixture.whenStable();
    expect([all.result, fit.result, parts.controller.pending()]).toEqual([true, true, false]);
    expect(parts.viewport.viewport()).toEqual(expected(one));
    // This was the first fit.
    expect(parts.viewport.initialized()).toBe(true);
    measure('a');
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(expected(one));
  });

  it('sees a layout the application has written in the same handler', async () => {
    const { component, fixture } = await measured();
    component.nodes.update(change('b', { position: { x: 100, y: 1500 } }));
    const fit = watch(parts.controller.fitView());
    await fixture.whenStable();
    expect(parts.nodes.geometry('b')?.positionAbsolute.y).toBe(1500);
    expect(parts.viewport.viewport()).toEqual(expected());
    expect(fit.result).toBe(true);
  });

  it('sees nodes the application has loaded in the same handler, once they are measured', async () => {
    const { component, fixture } = await measured();
    component.nodes.set([bare('new', 4000, 4000)]);
    const fit = watch(parts.controller.fitView({ nodes: [{ id: 'new' }] }));
    await fixture.whenStable();
    expect([fit.result, parts.controller.pending()]).toEqual([undefined, true]);
    measure('new');
    await fixture.whenStable();
    expect(fit.result).toBe(true);
    expect(parts.viewport.viewport()).toEqual(expected());
  });

  it('leaves the viewport to a move that came after it, whatever the nodes do', async () => {
    const { component, fixture } = await measured();
    component.nodes.update(change('b', { position: { x: 100, y: 1500 } }));
    void parts.controller.fitView();
    const next = { x: 5, y: 5, zoom: 1 };
    await parts.viewport.setViewport(next);
    await fixture.whenStable();
    expect(parts.viewport.viewport()).toEqual(next);
  });

  it('resolves with false when there is nothing to show', async () => {
    const { component, fixture } = await measured();
    const before = parts.viewport.viewport();
    const answer = async (options?: FitViewOptions) => {
      const fit = watch(parts.controller.fitView(options));
      await fixture.whenStable();
      return fit.result;
    };
    expect(await answer({ nodes: [{ id: 'nobody' }] })).toBe(false);
    component.nodes.update(change('a', { hidden: true }));
    await fixture.whenStable();
    expect(await answer({ nodes: [{ id: 'a' }] })).toBe(false);
    component.nodes.set([]);
    await fixture.whenStable();
    expect(await answer()).toBe(false);
    expect(parts.viewport.viewport()).toEqual(before);
    expect(parts.controller.pending()).toBe(false);
  });
});

it('does not fit again when a node is dragged after the wheel has interrupted it', async () => {
  const { component, fixture } = await measured();
  const fit = watch(parts.controller.fitView({ duration: 5000 }));
  await fixture.whenStable();
  clock.advance(100);
  parts.viewport.beginMovement(new WheelEvent('wheel')).end(null);
  await fixture.whenStable();
  expect(fit.result).toBe(false);
  const before = parts.viewport.viewport();
  for (const x of [10, 20, 30]) {
    component.nodes.update(change('a', { position: { x, y: 0 }, dragging: true }));
    await fixture.whenStable();
    clock.tick();
  }
  expect(parts.viewport.viewport()).toEqual(before);
});
