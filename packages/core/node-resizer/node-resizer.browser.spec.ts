import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Node } from '@wireloom/kernel';
import { cdp } from 'vitest/browser';
import { render, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { NodeResizeControl, NodeResizer } from './public-api';

@Component({
  selector: 'app-task',
  imports: [NodeResizeControl, NodeResizer],
  template: `<wl-node-resizer [handleStyle]="{ width: 9, height: 9 }" />
    <wl-node-resize-control position="right" style="background: transparent; border: none"
      ><b>icon</b></wl-node-resize-control
    >`,
})
class Task {}

@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: `
    <div style="width: 900px; height: 600px">
      <wire-loom [(nodes)]="nodes" [(viewport)]="viewport" [nodeTypes]="{ task: Task }" />
    </div>
  `,
  styleUrl: '../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  protected readonly Task = Task;
  readonly viewport = signal({ x: 60, y: 60, zoom: 1 });
  // The frame of the test is about 400 pixels wide, and the mouse has to stay in it.
  readonly nodes = signal<Node[]>([
    testNode('group', 50, 50, { type: 'task', width: 250, height: 200 }),
    testNode('child', 100, 80, { parentId: 'group', extent: 'parent' }),
  ]);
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

const centre = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return [left + width / 2, top + height / 2] as const;
};

describe('<wl-node-resizer> in a browser', () => {
  it('has its handles on the corners at every zoom, and they never get smaller', async () => {
    const { component, element, fixture } = await render(Page);
    for (const zoom of [1, 0.5, 2]) {
      component.viewport.set({ x: 60, y: 60, zoom });
      await fixture.whenStable();
      const node = element('[data-id="group"]').getBoundingClientRect();
      const at = (classes: string) => centre(element(`wl-node-resizer .handle${classes}`));
      const border = zoom;
      for (const [classes, x, y] of [
        ['.top.left', node.left, node.top],
        ['.top.right', node.right, node.top],
        ['.bottom.left', node.left, node.bottom],
        ['.bottom.right', node.right, node.bottom],
      ] as const) {
        const [left, top] = at(classes);
        expect(Math.abs(left - x)).toBeLessThanOrEqual(border + 0.5);
        expect(Math.abs(top - y)).toBeLessThanOrEqual(border + 0.5);
      }
      // Nine pixels and a border.
      const handle = element('wl-node-resizer .handle').getBoundingClientRect();
      expect(handle.width).toBeCloseTo(11 * Math.max(1, zoom), 0);
    }
  });

  it('resizes a parent with the mouse around a child that stays where it is', async () => {
    const { component, element, fixture } = await render(Page);
    const child = element('[data-id="child"]').getBoundingClientRect();
    const drag = async (selector: string, dx: number, dy: number) => {
      const [x, y] = centre(element(selector));
      await mouse('mouseMoved', x, y, 0);
      await mouse('mousePressed', x, y);
      await mouse('mouseMoved', x + dx / 2, y + dy / 2);
      await mouse('mouseMoved', x + dx, y + dy);
      await mouse('mouseReleased', x + dx, y + dy);
      await fixture.whenStable();
    };
    await drag('wl-node-resizer .handle.top.left', 30, 20);
    expect(component.nodes()).toMatchObject([
      { position: { x: 80, y: 70 }, width: 220, height: 180 },
      { position: { x: 70, y: 60 }, width: 100, height: 40 },
    ]);
    expect(element('[data-id="child"]').getBoundingClientRect()).toEqual(child);
    // The content of a control takes hold as well, and the child is the limit.
    await drag('wl-node-resize-control b', -300, 0);
    expect(component.nodes()[0]).toMatchObject({ position: { x: 80, y: 70 }, width: 170, height: 180 });
    expect(component.viewport()).toEqual({ x: 60, y: 60, zoom: 1 });
  });
});

const providers = [provideClientHydration()];

describe('hydration of a node resizer', () => {
  it('reports nothing and keeps every element', async () => {
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const controls = () => [...document.querySelectorAll<HTMLElement>('.angular-flow__resize-control')];
    const look = () => controls().map(({ className, style }) => [className, style.width, style.scale]);
    const server = controls();
    const before = look();
    expect(server.length).toBe(9);
    expect(document.querySelector('[ngh]')).not.toBeNull();

    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers });
    await app.whenStable();
    expect(document.querySelector('[ngh]')).toBeNull();
    expect(controls().filter((control, index) => control !== server[index])).toEqual([]);
    expect(look()).toEqual(before);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();
    app.destroy();
  });
});
