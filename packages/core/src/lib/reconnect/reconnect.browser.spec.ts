// Moving an end of an edge with the mouse of the browser itself (Chrome DevTools Protocol).
import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { NodesState, injectEdgeContext } from '@wireloom/primitives';
import { cdp } from 'vitest/browser';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { BaseEdge } from '../edges';
import { Wireloom } from '../flow';
import { EdgeReconnectAnchor } from './index';

let nodes: NodesState;

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    nodes = inject(NodesState);
  }
}

@Component({
  selector: 'g[appGripEdge]',
  imports: [BaseEdge, EdgeReconnectAnchor],
  template: `
    <svg:g wlBaseEdge [path]="path()" />
    <wl-edge-reconnect-anchor type="target" [position]="{ x: 300, y: 50 }"><i>grip</i></wl-edge-reconnect-anchor>
  `,
})
class GripEdge {
  private readonly edge = injectEdgeContext();
  protected readonly path = computed(() => `M${String(this.edge.sourceX())},0 L${String(this.edge.targetX())},0`);
}

@Component({
  imports: [Probe, Wireloom],
  template: `<div style="width: 600px; height: 400px">
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [edgeTypes]="types"
      edgesReconnectable
      elevateEdgesOnSelect
      (reconnectEnd)="ended.push($event.edge.id)"
    >
      <app-probe />
    </wire-loom>
  </div>`,
  styleUrls: ['../../../../primitives/styles/primitives.css', '../../../styles/style.css'],
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<Node[]>(
    (
      [
        ['a', 0, 0],
        ['b', 0, 250],
        ['c', 300, 250],
      ] as const
    ).map(([id, x, y]) => ({ id, position: { x, y }, data: { label: id }, width: 150, height: 40 })),
  );
  readonly edges = signal<Edge[]>([{ id: 'e', type: 'straight', source: 'a', target: 'b' }]);
  readonly types = { grip: GripEdge };
  readonly ended: string[] = [];
}

type Point = readonly [number, number];

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
async function drag(flow: Element, ...points: readonly Point[]): Promise<void> {
  const { left, top } = flow.getBoundingClientRect();
  const frame = window.frameElement as HTMLElement | null;
  const outer = frame?.getBoundingClientRect();
  const scale = frame && outer ? outer.width / frame.offsetWidth : 1;
  const protocol = cdp() as unknown as { send(method: string, params: object): Promise<unknown> };
  const send = (type: string, [x, y]: Point, more: object) =>
    protocol.send('Input.dispatchMouseEvent', {
      type,
      x: (outer?.left ?? 0) + ((frame?.clientLeft ?? 0) + left + x) * scale,
      y: (outer?.top ?? 0) + ((frame?.clientTop ?? 0) + top + y) * scale,
      ...more,
    });
  const [first = [0, 0], ...others] = points;
  const last = others.at(-1) ?? first;
  await send('mouseMoved', first, {});
  await send('mousePressed', first, { button: 'left', buttons: 1, clickCount: 1 });
  for (const point of others) await send('mouseMoved', point, { button: 'left', buttons: 1 });
  await send('mouseReleased', last, { button: 'left', buttons: 0, clickCount: 1 });
}

async function show() {
  const page = await render(Page);
  await expect.poll(() => nodes.handles('c')?.target).toHaveLength(1);
  await page.fixture.whenStable();
  return { ...page, flow: page.element('wire-loom') };
}

it('an anchor of a built-in edge beside the handle moves its end, or puts it back', async () => {
  const { component, fixture, flow } = await show();
  // The target handle of `b` is at 75, 250, and the anchor of radius 10 above it.
  await drag(flow, [75, 238], [200, 180], [220, 150]);
  expect(component.edges()).toMatchObject([{ id: 'e', target: 'b' }]);
  expect(component.ended).toEqual(['e']);
  await fixture.whenStable();
  await drag(flow, [75, 238], [200, 180], [375, 250]);
  expect(component.edges()).toMatchObject([{ id: 'xy-edge__a-c', source: 'a', target: 'c' }]);
});

it('the grip of a custom edge does the same where the application puts it', async () => {
  const { component, fixture, flow } = await show();
  component.edges.set([{ id: 'e', type: 'grip', source: 'a', target: 'b', reconnectable: 'target' }]);
  await fixture.whenStable();
  await drag(flow, [300, 50], [320, 100], [375, 250]);
  expect(component.edges()).toMatchObject([{ id: 'xy-edge__a-c', type: 'grip', target: 'c' }]);
});

it('the anchor of the selected edge is on top where two overlap', async () => {
  const { component, fixture, flow } = await show();
  const selected: Edge = { id: 'selected', type: 'straight', source: 'a', target: 'b', selected: true };
  component.edges.set([selected, { id: 'other', type: 'straight', source: 'c', target: 'b' }]);
  await fixture.whenStable();
  await drag(flow, [75, 238], [200, 180], [375, 250]);
  expect(component.edges()).toMatchObject([
    { id: 'other', target: 'b' },
    { id: 'xy-edge__a-c', target: 'c' },
  ]);
});
