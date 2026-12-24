import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Edge, Viewport } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import { provideFlowBehavior, provideWireloom, withClock } from '../config';
import { EdgesState, NodesState, ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { injectFlowRuntime, type FlowRuntime } from '../scope';
import { RenderCounter, SampleDriver, chainEdges, gridNodes, render, renderOnServer } from '../testing-internal';
import { injectViewport } from '../state/viewport';
import { WlViewport } from './index';

let runtime: FlowRuntime;
const clock = new ManualClock();
const providers = [
  provideWireloom(withClock(clock)),
  provideFlowBehavior(() => {
    runtime = injectFlowRuntime();
  }),
];

@Component({ selector: 'app-zoom', template: '{{ viewport().zoom }}' })
class ZoomLabel {
  readonly viewport = injectViewport();
}

@Component({
  selector: 'app-page',
  imports: [WlFlow, WlViewport, ZoomLabel],
  template: `
    <div
      wlFlow
      [viewport]="viewport()"
      (viewportChange)="changed($event)"
      [controlled]="controlled()"
      (move)="moved($event.viewport)"
    >
      <main wlViewport #layer="wlViewport">{{ layer.viewport().zoom }}</main>
      <app-zoom />
    </div>
  `,
})
class Page {
  readonly viewport = signal<Viewport>({ x: 1, y: 2, zoom: 1 });
  readonly controlled = signal(false);
  readonly layer = viewChild.required(WlViewport);
  readonly label = viewChild.required(ZoomLabel);
  moved: (viewport: Viewport) => void = () => undefined;
  changed = (viewport: Viewport): void => {
    this.viewport.set(viewport);
  };
}

@Component({
  selector: 'app-saved',
  imports: [WlFlow, WlViewport],
  template: '<div wlFlow [defaultViewport]="{ x: 30, y: -4.5, zoom: 1.25 }"><div wlViewport></div></div>',
})
class Saved {}

@Component({ selector: 'app-mover', template: '' })
class Mover {
  constructor() {
    void inject(ViewportState).zoomTo(2, { duration: 300 });
  }
}
@Component({
  selector: 'app-moved',
  imports: [Mover, WlFlow, WlViewport],
  template: '<div wlFlow><div wlViewport></div><app-mover /></div>',
})
class Moved {}

const drive = () => new SampleDriver(runtime.input, clock);

describe('wlViewport', () => {
  it('shows the bound viewport on any element, with the class of the stylesheet', async () => {
    const { component, element, fixture } = await render(Page, providers);
    const { style, classList } = element('main');
    expect([...classList]).toEqual(['wl-viewport']);
    expect(style.transform).toBe('translate(1px, 2px) scale(1)');
    component.viewport.set({ x: 3, y: 4, zoom: 1.5 });
    fixture.detectChanges();
    expect(style.transform).toBe('translate(3px, 4px) scale(1.5)');
    expect(element('main').textContent + element('app-zoom').textContent).toBe('1.51.5');
    expect(component.label().viewport).toBe(component.layer().viewport);
  });

  it('writes the transform in the handler of the input, and the viewport back to the application', async () => {
    const { component, element, fixture } = await render(Page, providers);
    const driver = drive();
    driver.down({ x: 0, y: 0 });
    driver.move({ x: 10, y: 10 });
    expect(element('main').style.transform).toBe('translate(11px, 12px) scale(1)');
    expect(component.viewport()).toEqual({ x: 11, y: 12, zoom: 1 });
    driver.up();
    await fixture.whenStable();
    expect(element('main').style.transform).toBe('translate(11px, 12px) scale(1)');
  });

  it('shows a viewport the application goes back to', async () => {
    const { component, element, fixture } = await render(Page, providers);
    const before = component.viewport();
    component.moved = () => {
      component.viewport.set(before);
    };
    drive().drag({ x: 0, y: 0 }, { x: 10, y: 10 });
    await fixture.whenStable();
    // The binding has not changed since the last render, so this is still what the flow has made of it.
    expect(runtime.viewport.viewport()).toEqual({ x: 11, y: 12, zoom: 1 });
    component.viewport.set({ ...before });
    await fixture.whenStable();
    expect(element('main').style.transform).toBe('translate(1px, 2px) scale(1)');
  });

  it('never leaves the place a controlling parent has chosen', async () => {
    const { component, element, fixture } = await render(Page, providers);
    component.controlled.set(true);
    const proposed: number[] = [];
    component.changed = ({ x }) => {
      proposed.push(x);
    };
    await fixture.whenStable();
    const { style } = element('main');
    const driver = drive();
    driver.down({ x: 0, y: 0 });
    for (const x of [10, 20, 30]) {
      driver.move({ x, y: 0 });
      expect(style.transform).toBe('translate(1px, 2px) scale(1)');
      await fixture.whenStable();
      expect(style.transform).toBe('translate(1px, 2px) scale(1)');
    }
    driver.up();
    await fixture.whenStable();
    expect(style.transform).toBe('translate(1px, 2px) scale(1)');

    expect(proposed).toEqual([11, 21, 31]);

    // One that accepts, but only to the right.
    component.changed = ({ x, zoom }) => {
      component.viewport.set({ x: Math.max(0, x), y: 5, zoom });
    };
    driver.down({ x: 0, y: 0 });
    for (const x of [-10, 20]) {
      driver.move({ x, y: 50 });
      await fixture.whenStable();
    }
    expect(style.transform).toBe('translate(30px, 5px) scale(1)');
  });

  it('is in the HTML of the server, with nothing attached', async () => {
    expect(await renderOnServer(Saved, providers)).toMatch(
      /class="wl-viewport" style="transform: ?translate\(30px, -4\.5px\) scale\(1\.25\);?"/,
    );
    expect(await renderOnServer(Page, providers)).toContain('translate(1px, 2px) scale(1)');
    // A program can move the viewport there, but no transition runs.
    expect(await renderOnServer(Moved, providers)).toContain('scale(2)');
    expect(clock.scheduled).toBe(0);
  });
});

const renders = new RenderCounter();

@Component({ selector: 'app-node', template: '{{ count() }}{{ x() }}' })
class NodeView {
  readonly id = input.required<string>();
  private readonly nodes = inject(NodesState);
  protected readonly x = computed(() => this.nodes.node(this.id())?.position.x);
  protected readonly count = (): string => renders.count('node');
}
@Component({ selector: 'app-edge', template: '{{ count() }}{{ edge()?.source }}' })
class EdgeView {
  readonly id = input.required<string>();
  private readonly edges = inject(EdgesState);
  protected readonly edge = computed((): Edge | undefined => this.edges.edge(this.id()));
  protected readonly count = (): string => renders.count('edge');
}
@Component({
  imports: [EdgeView, NodeView, WlFlow, WlViewport],
  template: `
    <div wlFlow>
      <div wlViewport>
        @for (id of edges(); track id) {
          <app-edge [id]="id" />
        }
        @for (id of nodes(); track id) {
          <app-node [id]="id" />{{ count() }}
        }
      </div>
    </div>
  `,
})
class Large {
  readonly nodes = signal<readonly string[]>([]);
  readonly edges = signal<readonly string[]>([]);
  protected readonly count = (): string => renders.count('list');
}

it('pans 10,000 nodes with one signal write and one style write per frame, and renders none of them', async () => {
  const { component, element, fixture } = await render(Large, providers);
  const nodes = gridNodes(10_000);
  const edges = chainEdges(nodes);
  runtime.nodes.setNodes(nodes);
  runtime.edges.setEdges(edges);
  component.nodes.set(nodes.map(({ id }) => id));
  component.edges.set(edges.map(({ id }) => id));
  await fixture.whenStable();
  expect(renders.take()).toMatchObject({ node: 10_000, edge: 9_999 });

  // It runs again for every change of the signal that a render sees.
  const values: Viewport[] = [];
  TestBed.runInInjectionContext(() =>
    effect(() => {
      values.push(runtime.viewport.viewport());
    }),
  );
  await fixture.whenStable();
  values.length = 0;
  const styles: MutationRecord[] = [];
  const observer = new MutationObserver((records) => styles.push(...records));
  observer.observe(element('.wl-flow'), { attributes: true, subtree: true });

  const driver = drive();
  driver.down({ x: 0, y: 0 });
  for (let frame = 1; frame <= 5; frame++) {
    driver.move({ x: frame * 10, y: 0 });
    await fixture.whenStable();
    expect(values).toHaveLength(frame);
    styles.push(...observer.takeRecords());
    expect(styles).toHaveLength(frame);
  }
  driver.up();
  await fixture.whenStable();
  observer.disconnect();
  expect(styles.every(({ target }) => target === element('.wl-viewport'))).toBe(true);
  expect(renders.take()).toEqual({});
}, 60_000);
