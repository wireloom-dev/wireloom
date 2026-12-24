// Connecting with the mouse and the fingers of the browser itself (Chrome DevTools Protocol), on plain
// elements with nothing but primitives.css, in the page and in a shadow root.
import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { cdp } from 'vitest/browser';
import type { Connection, ConnectionLineType, Node } from '@wireloom/kernel';
import { NodesState, ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { WlHandle } from '../handle';
import { WlNodeView } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { render } from '../testing-internal';
import { WlViewport } from '../viewport';
import { WlConnectionLine } from './index';

@Component({ selector: 'app-probe', template: '' })
class Probe {
  readonly nodes = inject(NodesState);
  readonly viewport = inject(ViewportState);
}

const template = `
  <div style="width: 600px; height: 400px">
    <section
      wlFlow
      [(appNodes)]="nodes"
      [connectionLineType]="type()"
      (connect)="made.push($event)"
      (connectStart)="log.push('start')"
      (connectEnd)="log.push('end')"
      (clickConnectStart)="log.push('click start')"
      (clickConnectEnd)="log.push('click end')"
    >
      <app-probe />
      <article wlViewport>
        <svg style="position: absolute; overflow: visible; pointer-events: none">
          <g wlConnectionLine #line="wlConnectionLine">
            @if (line.inProgress()) { <path [attr.d]="line.path()" /> }
          </g>
        </svg>
        @for (node of nodes(); track node.id) {
          <div class="box" wlNodeView [id]="node.id">
            <i wlHandle type="target" position="left"></i>
            <i wlHandle type="source" position="right" style="left: 90px"></i>
          </div>
        }
      </article>
    </section>
  </div>
`;
const styles = `
  .box { width: 100px; height: 40px }
  .box > * { position: absolute; top: 15px; left: 0; width: 10px; height: 10px }
`;
const imports = [Probe, ShownNodes, WlConnectionLine, WlFlow, WlHandle, WlNodeView, WlViewport];
const styleUrl = '../../../styles/primitives.css';

class Canvas {
  readonly nodes = signal<readonly Node[]>([
    { id: 'a', position: { x: 50, y: 50 }, data: {} },
    { id: 'b', position: { x: 300, y: 200 }, data: {} },
  ]);
  readonly type = signal<ConnectionLineType>('straight');
  readonly made: Connection[] = [];
  readonly log: string[] = [];
}
@Component({ imports, template, styles, styleUrl, encapsulation: ViewEncapsulation.None })
class Page extends Canvas {}
@Component({ imports, template, styles, styleUrl, encapsulation: ViewEncapsulation.ShadowDom })
class ShadowPage extends Canvas {}

interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}
const protocol = (): Protocol => cdp() as unknown as Protocol;

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function toPage(x: number, y: number): { x: number; y: number } {
  const frame = window.frameElement as HTMLElement | null;
  if (!frame) return { x, y };
  const rect = frame.getBoundingClientRect();
  const scale = rect.width / frame.offsetWidth;
  return { x: rect.left + (frame.clientLeft + x) * scale, y: rect.top + (frame.clientTop + y) * scale };
}

async function show(page: typeof Page | typeof ShadowPage) {
  const { fixture, component, host } = await render<Canvas>(page);
  const root = host.shadowRoot ?? host;
  const probe = fixture.debugElement.query(By.directive(Probe)).componentInstance as Probe;
  await expect.poll(() => probe.nodes.handles('b')?.target).toHaveLength(1);
  const flow = root.querySelector('section');
  if (!flow) throw new Error('The page has no flow.');
  const { left, top } = flow.getBoundingClientRect();
  const mouse = (type: string, [x, y]: readonly [number, number], more: object = {}) =>
    protocol().send('Input.dispatchMouseEvent', { type, ...toPage(left + x, top + y), button: 'none', ...more });
  const touch = (type: string, ...points: readonly (readonly [number, number])[]) =>
    protocol().send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ ...toPage(left + x, top + y), id })),
    });
  return { fixture, component, probe, mouse, touch, path: () => root.querySelector('path')?.getAttribute('d') };
}

const pressed = { button: 'left', buttons: 1, clickCount: 1 };
const a = [145, 70] as const;
const b = [305, 220] as const;

afterEach(async () => {
  await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
});

describe.each([
  ['a plain page', Page],
  ['a shadow root', ShadowPage],
])('in %s', (_, page) => {
  it('dragging from handle to handle connects them, and the line follows', async () => {
    const { component, fixture, mouse, path } = await show(page);
    await mouse('mouseMoved', a);
    await mouse('mousePressed', a, pressed);
    await mouse('mouseMoved', [200, 100], pressed);
    await fixture.whenStable();
    expect(path()).toBe('M 145,70L 200,100');
    expect(component.log).toEqual(['start']);
    // The pointer is captured, and the handle under it is found all the same.
    await mouse('mouseMoved', b, pressed);
    await fixture.whenStable();
    expect(path()).toBe('M 145,70L 305,220');
    await mouse('mouseReleased', b, pressed);
    await fixture.whenStable();
    expect(component.made).toEqual([{ source: 'a', sourceHandle: null, target: 'b', targetHandle: null }]);
    expect([component.log, path()]).toEqual([['start', 'end'], undefined]);
  });

  it('clicking two handles connects them', async () => {
    const { component, mouse } = await show(page);
    for (const point of [a, b]) {
      await mouse('mouseMoved', point);
      await mouse('mousePressed', point, pressed);
      await mouse('mouseReleased', point, pressed);
    }
    expect(component.made).toMatchObject([{ source: 'a', target: 'b' }]);
    expect(component.log).toEqual(['click start', 'click end']);
  });

  it('a finger connects, and a second one does not end it', async () => {
    const { component, touch, probe } = await show(page);
    await touch('touchStart', a);
    await touch('touchMove', [200, 100]);
    await touch('touchStart', [200, 100], [350, 350]);
    await touch('touchMove', [205, 105], [330, 300]);
    expect(component.log).toEqual(['start']);
    await touch('touchMove', b, [330, 300]);
    await touch('touchEnd');
    expect(component.made).toMatchObject([{ source: 'a', target: 'b' }]);
    expect(probe.viewport.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('the line stays at the pointer while the auto-pan moves the viewport', async () => {
    const { component, mouse, probe, path } = await show(page);
    await mouse('mouseMoved', a);
    await mouse('mousePressed', a, pressed);
    await mouse('mouseMoved', [5, 300], pressed);
    await expect.poll(() => probe.viewport.viewport().x).toBeGreaterThan(50);
    await mouse('mouseMoved', [200, 300], pressed);
    const { x } = probe.viewport.viewport();
    await expect.poll(path).toBe(`M 145,70L ${String(200 - x)},300`);
    await mouse('mouseReleased', [200, 300], pressed);
    expect(component.made).toEqual([]);
    expect(probe.viewport.viewport().x).toBe(x);
  });
});
