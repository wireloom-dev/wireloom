import { Component, ViewEncapsulation, input, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Position, type Align, type Node } from '@wireloom/kernel';
import { userEvent } from 'vitest/browser';
import { render, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { NodeToolbar } from './public-api';

@Component({
  selector: 'app-task',
  imports: [NodeToolbar],
  template: `<wl-node-toolbar [isVisible]="show()" [position]="side()" [align]="align()"
      ><button type="button" [style.width.px]="30" [style.height.px]="20">+</button></wl-node-toolbar
    >task`,
})
class Task {
  readonly data = input.required<Record<string, unknown>>();
  protected readonly show = () => this.data()['show'] as boolean | undefined;
  protected readonly side = () => this.data()['side'] as Position;
  protected readonly align = () => this.data()['align'] as Align;
}

const sides = [Position.Top, Position.Right, Position.Bottom, Position.Left];
const alignments: readonly Align[] = ['start', 'center', 'end'];

@Component({
  selector: 'app-root',
  imports: [NodeToolbar, Wireloom],
  template: `
    <div style="width: 900px; height: 600px">
      <wire-loom [(nodes)]="nodes" [(viewport)]="viewport" [nodeTypes]="{ task: Task }" (paneClick)="paneClicks = 1">
        <wl-node-toolbar [nodeId]="['right-center', 'left-center']" [isVisible]="true" position="bottom"
          ><span>both</span></wl-node-toolbar
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  protected readonly Task = Task;
  paneClicks = 0;
  readonly viewport = signal({ x: 60, y: 60, zoom: 1 });
  readonly nodes = signal<Node[]>([
    ...sides.flatMap((side, column) =>
      alignments.map((align, row) =>
        testNode(`${side}-${align}`, column * 180, row * 100, { type: 'task', data: { side, align, show: true } }),
      ),
    ),
    testNode('hidden', 0, 320, { type: 'task', data: { side: 'top', align: 'center' } }),
  ]);
}

const find = (kind: 'node' | 'node-toolbar', id: string) => {
  const found = document.querySelector<HTMLElement>(`.angular-flow__${kind}[data-id="${id}"]`);
  if (!found) throw new Error(`There is no ${kind} ${id}.`);
  return found.getBoundingClientRect();
};

/** The distance of every toolbar to its node, on its side and along it. All zeroes and tens when it is right. */
function check(): void {
  for (const side of sides) {
    for (const align of alignments) {
      const node = find('node', `${side}-${align}`);
      const toolbar = find('node-toolbar', `${side}-${align}`);
      expect([toolbar.width, toolbar.height]).toEqual([30, expect.any(Number)]);
      const gap = {
        top: node.top - toolbar.bottom,
        right: toolbar.left - node.right,
        bottom: toolbar.top - node.bottom,
        left: node.left - toolbar.right,
      }[side];
      expect(gap).toBeCloseTo(10, 0);
      const [from, extent] =
        side === 'top' || side === 'bottom' ? (['x', 'width'] as const) : (['y', 'height'] as const);
      const along = { start: 0, center: 0.5, end: 1 }[align];
      expect(toolbar[from] + toolbar[extent] * along).toBeCloseTo(node[from] + node[extent] * along, 0);
    }
  }
}

describe('<wl-node-toolbar> in a browser', () => {
  it('is on its side of the node at every zoom, and keeps its size', async () => {
    const { component, fixture } = await render(Page);
    check();
    const height = find('node-toolbar', 'top-center').height;
    component.viewport.set({ x: 20, y: 30, zoom: 0.6 });
    await fixture.whenStable();
    check();
    expect(find('node-toolbar', 'top-center').height).toBe(height);
  });

  it('can be clicked, and a press on it is none of the pane', async () => {
    const { component, element } = await render(Page);
    const button = element('.angular-flow__node-toolbar[data-id="top-center"] button');
    const clicks: Event[] = [];
    button.addEventListener('click', (event) => clicks.push(event));
    await userEvent.click(button);
    await userEvent.dragAndDrop(button, element('.angular-flow__pane'), { targetPosition: { x: 500, y: 500 } });
    expect(clicks.length).toBe(1);
    expect(component.viewport()).toEqual({ x: 60, y: 60, zoom: 1 });
    expect(component.paneClicks).toBe(0);
  });
});

const providers = [provideClientHydration()];

describe('hydration of node toolbars', () => {
  it('reports nothing, keeps every element, and shows a toolbar that was hidden', async () => {
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('app-root, app-root *')];
    const toolbars = () => [...document.querySelectorAll('.angular-flow__node-toolbar')];
    const server = elements();
    const before = toolbars().map((toolbar) => toolbar.getAttribute('data-id'));
    expect(before.length).toBe(13);
    expect(document.querySelector('[ngh]')).not.toBeNull();

    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(document.body, { childList: true, subtree: true });
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers });
    await app.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();

    expect(document.querySelector('[ngh]')).toBeNull();
    const now = elements();
    expect(now.length).toBe(server.length);
    expect(now.filter((element, index) => element !== server[index])).toEqual([]);
    const moved = changes.flatMap((change) => [...change.addedNodes, ...change.removedNodes]);
    expect(moved.filter((node) => node.nodeType === 1)).toEqual([]);
    expect(toolbars().map((toolbar) => toolbar.getAttribute('data-id'))).toEqual(before);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();

    const page = app.components[0]?.instance as Page;
    page.nodes.update((nodes) => nodes.map((node) => (node.id === 'hidden' ? { ...node, selected: true } : node)));
    await app.whenStable();
    expect(document.querySelector('.angular-flow__node-toolbar[data-id="hidden"]')?.textContent).toBe('+');
    app.destroy();
  });
});
