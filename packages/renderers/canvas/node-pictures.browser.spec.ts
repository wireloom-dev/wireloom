import { Component, ViewEncapsulation, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, WlNodeType, type Edge, type Node } from '@wireloom/core';
import { injectFlowRuntime, type FlowRuntime } from '@wireloom/primitives';
import { page as browser, userEvent } from 'vitest/browser';
import { provideCanvasEdgeLayer } from './public-api';

/* Without the testing providers: the flow measures its nodes and asks the browser for its frames. */

let runtime: FlowRuntime | undefined;
@Component({ selector: 'app-probe', template: '', encapsulation: ViewEncapsulation.None })
class Probe {
  constructor() {
    runtime = injectFlowRuntime();
  }
}

@Component({
  selector: 'app-real',
  imports: [Probe, Wireloom, WlNodeType],
  template: `<wire-loom
    style="position: fixed; top: 0; left: 0; width: 600px; height: 400px"
    [(nodes)]="nodes"
    [(edges)]="edges"
    [(viewport)]="viewport"
    [minZoom]="0.1"
    ><app-probe />
    <ng-template wlNodeType="note"><input class="note" /></ng-template>
  </wire-loom>`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Real {
  readonly nodes = signal<Node[]>([
    ...Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      position: { x: (index % 4) * 173.3, y: Math.floor(index / 4) * 91.7 },
      data: { label: `the node ${String(index)}` },
    })),
    { id: 'note', type: 'note', position: { x: 0, y: 300 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'e', source: '0', target: '5' }]);
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function open() {
  await browser.viewport(640, 440);
  TestBed.configureTestingModule({ providers: [provideCanvasEdgeLayer({ levelOfDetail: { below: 0.5 } })] });
  const fixture = TestBed.createComponent(Real);
  const root = fixture.nativeElement as HTMLElement;
  const elements = () => root.querySelectorAll('.angular-flow__node').length;
  const zoom = async (zoom: number) => {
    fixture.componentInstance.viewport.set({ x: 13.7, y: 4.1, zoom });
    await fixture.whenStable();
  };
  await fixture.whenStable();
  const flow = runtime;
  if (!flow) throw new Error('No flow.');
  await expect.poll(() => flow.nodes.nodesInitialized()).toBe(true);
  return { page: fixture.componentInstance, root, elements, flow, zoom };
}

it('a node that comes back is where it was, with the size and the handles it had', async () => {
  const { page, elements, flow, zoom } = await open();
  const geometry = () => page.nodes().map(({ id }) => flow.nodes.geometry(id));
  const handles = () =>
    page.nodes().flatMap(({ id }) => {
      const { source, target } = flow.nodes.handles(id) ?? {};
      return [...(source ?? []), ...(target ?? [])].flatMap(({ x, y, width, height }) => [x, y, width, height]);
    });
  const nodes = page.nodes();
  const before = { geometry: geometry(), handles: handles() };
  expect(before.handles.length).toBeGreaterThan(90);
  for (const near of [0.7, 1.37]) {
    await zoom(0.3);
    expect(elements()).toBe(0);
    await zoom(near);
    await expect.poll(elements).toBe(13);
    for (let count = 0; count < 5; count++) await frame();
    expect(page.nodes()).toBe(nodes);
    expect(geometry().every((place, index) => place === before.geometry[index])).toBe(true);
    // The browser rounds where a handle is to a part of a pixel, so it is read a little different at each zoom.
    const moved = handles().map((value, index) => Math.abs(value - (before.handles[index] ?? Infinity)));
    expect(Math.max(...moved)).toBeLessThan(0.1);
  }
});

it('whoever types in a node goes on typing', async () => {
  const { root, elements, zoom } = await open();
  const input = root.querySelector<HTMLInputElement>('.note');
  if (!input) throw new Error('No input.');
  await userEvent.click(input);
  await userEvent.keyboard('one');
  await zoom(0.3);
  expect(elements()).toBe(1);
  await userEvent.keyboard(' two');
  await zoom(1);
  await expect.poll(elements).toBe(13);
  expect(root.querySelector('.note')).toBe(input);
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('one two');
});
