// An element of an application as a resize control, with the real mouse and nothing but primitives.css.
import { Component, Injector, ViewEncapsulation, signal, viewChild } from '@angular/core';
import type { CommittedTransaction, Node } from '@wireloom/kernel';
import { cdp } from 'vitest/browser';
import { FlowEvents } from '../contracts';
import { WlFlow } from '../flow';
import { WlNodeView } from '../node';
import { ShownNodes, change } from '../node/shown-nodes.test-d';
import { render } from '../testing-internal';
import { WlViewport } from '../viewport';
import { WlResizeControl } from './index';

@Component({
  imports: [ShownNodes, WlFlow, WlNodeView, WlResizeControl, WlViewport],
  template: `
    <div style="width: 600px; height: 400px">
      <div wlFlow [(appNodes)]="nodes" [defaultViewport]="{ x: 20, y: 10, zoom: 2 }" (nodeClick)="clicks = clicks + 1">
        <div wlViewport>
          @for (node of nodes(); track node.id) {
            <section wlNodeView [id]="node.id" style="background: silver">
              <button
                wlResizeControl
                position="top-left"
                minWidth="50"
                style="position: absolute; left: 0; top: 0; width: 10px; height: 10px; padding: 0"
                (click)="pressed = pressed + 1"
              >
                +
              </button>
            </section>
          }
        </div>
      </div>
    </div>
  `,
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<readonly Node[]>([
    { id: 'a', position: { x: 50, y: 40 }, data: {}, style: 'width: 100px; height: 60px' },
  ]);
  readonly injector = viewChild.required(WlFlow, { read: Injector });
  clicks = 0;
  pressed = 0;
}

const protocol = () => cdp() as unknown as { send(method: string, params: object): Promise<unknown> };

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function toPage(x: number, y: number) {
  const frame = window.frameElement as HTMLElement;
  const rect = frame.getBoundingClientRect();
  const scale = rect.width / frame.offsetWidth;
  return { x: rect.left + (frame.clientLeft + x) * scale, y: rect.top + (frame.clientTop + y) * scale };
}
const mouse = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', x: number, y: number, buttons = 1) =>
  protocol().send('Input.dispatchMouseEvent', { type, ...toPage(x, y), button: 'left', buttons, clickCount: 1 });

async function page() {
  const rendered = await render(Page);
  const node = rendered.element('section');
  await vi.waitFor(() => {
    expect(node.style.visibility).toBe('');
  });
  const done: CommittedTransaction[] = [];
  rendered.component
    .injector()
    .get(FlowEvents)
    .on('transaction', (transaction) => done.push(transaction));
  const { left, top } = rendered.element('button').getBoundingClientRect();
  return { ...rendered, done, node, x: left + 10, y: top + 10 };
}

describe('wlResizeControl in a browser', () => {
  it('resizes its node one to one with the mouse, as one transaction', async () => {
    const { component, done, fixture, node, x, y } = await page();
    const before = node.getBoundingClientRect();
    await mouse('mouseMoved', x, y, 0);
    await mouse('mousePressed', x, y);
    await mouse('mouseMoved', x + 20, y - 10);
    await mouse('mouseMoved', x + 40, y - 20);
    await mouse('mouseReleased', x + 40, y - 20);
    await fixture.whenStable();
    const after = node.getBoundingClientRect();
    expect([after.left - before.left, after.top - before.top]).toEqual([40, -20]);
    expect([after.right, after.bottom]).toEqual([before.right, before.bottom]);
    expect(component.nodes()[0]).toMatchObject({ position: { x: 70, y: 30 }, width: 80, height: 70 });
    // The browser has measured the new size by now, and that is no change.
    expect(done.map(({ meta }) => meta.label)).toEqual(['resize']);
    expect([component.clicks, component.pressed]).toEqual([0, 0]);

    component.nodes.update(change('a', { width: 100 }));
    await fixture.whenStable();
    expect(node.offsetWidth).toBe(100);
  });

  it('leaves a click to the element and to the node', async () => {
    const { component, done, x, y } = await page();
    await mouse('mouseMoved', x, y, 0);
    await mouse('mousePressed', x, y);
    await mouse('mouseReleased', x, y);
    expect([component.clicks, component.pressed]).toEqual([1, 1]);
    // The click selects the node, and nothing is resized.
    expect(done).toMatchObject([{ meta: { origin: 'user' }, nodeChanges: [{ type: 'select' }] }]);
  });
});
