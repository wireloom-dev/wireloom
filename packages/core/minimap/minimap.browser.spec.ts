// The minimap in a real browser: what the mouse and the wheel do on it, what ten thousand nodes cost and what
// hydration keeps.
import { APP_ID, Component, ViewEncapsulation, inject, input, signal, viewChild } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom } from '@wireloom/core';
import type { Node, Viewport } from '@wireloom/kernel';
import { FLOW_OVERRIDES, FlowMeasurer, NodesState, ViewportState, WlFlow } from '@wireloom/primitives';
import { cdp, userEvent } from 'vitest/browser';
import { RenderCounter, fake, gridNodes, render, testNode } from '../../primitives/src/lib/testing-internal';
import { MiniMap, MiniMapNodeTemplate, type MiniMapClickEvent } from './public-api';

/** The stylesheets in the order an application loads them. */
@Component({
  selector: 'app-styles',
  template: '',
  styleUrls: ['../../primitives/styles/primitives.css', '../styles/style.css'],
  encapsulation: ViewEncapsulation.None,
})
class Styles {}

interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function toPage(x: number, y: number): { x: number; y: number } {
  const frame = window.frameElement as HTMLElement | null;
  if (!frame) return { x, y };
  const rect = frame.getBoundingClientRect();
  const scale = rect.width / frame.offsetWidth;
  return { x: rect.left + (frame.clientLeft + x) * scale, y: rect.top + (frame.clientTop + y) * scale };
}
const mouse = (type: string, x: number, y: number, more: object = {}) =>
  (cdp() as unknown as Protocol).send('Input.dispatchMouseEvent', { type, ...toPage(x, y), button: 'none', ...more });
const left = { button: 'left', buttons: 1, clickCount: 1 };

describe('the mouse on <wl-minimap>', () => {
  @Component({
    imports: [MiniMap, Styles, Wireloom],
    template: `
      <app-styles />
      <div style="width: 360px; height: 400px">
        <wire-loom [nodes]="nodes" [(viewport)]="viewport">
          <wl-minimap
            nodeColor="rgb(1, 2, 3)"
            [pannable]="active()"
            [zoomable]="active()"
            (minimapClick)="clicks.push($event)"
            (nodeClick)="nodeClicks.push($event.node.id)"
          />
        </wire-loom>
      </div>
    `,
  })
  class Page {
    readonly nodes = [testNode('a', 0, 0), testNode('b', 1900, 1000)];
    readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
    readonly active = signal(true);
    readonly clicks: MiniMapClickEvent[] = [];
    readonly nodeClicks: string[] = [];
    readonly state = viewChild.required(WlFlow, { read: ViewportState });
  }

  async function show() {
    const page = await render(Page);
    await vi.waitFor(() => {
      expect(page.component.state().size()).toEqual({ width: 360, height: 400 });
    });
    await page.fixture.whenStable();
    const svg = page.element('.angular-flow__minimap-svg').getBoundingClientRect();
    const first = page.element('.angular-flow__minimap-node');
    const second = page.element('g:nth-of-type(2) > .angular-flow__minimap-node');
    return { ...page, svg, first, second };
  }

  it('is at the bottom right of the flow, over the canvas, with the colours of its inputs', async () => {
    const { element, first, svg } = await show();
    const flow = element('wire-loom').getBoundingClientRect();
    expect([svg.width, svg.height]).toEqual([200, 150]);
    expect(flow.right - svg.right).toBeCloseTo(15, 0);
    expect(flow.bottom - svg.bottom).toBeLessThan(40);
    expect(getComputedStyle(first).fill).toBe('rgb(1, 2, 3)');
    expect(first.getBoundingClientRect().width).toBeGreaterThan(5);
  });

  it('drags the viewport to where the pointer is on the minimap', async () => {
    const { component, svg } = await show();
    const [x, y] = [svg.left + 60, svg.top + 50];
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, left);
    await mouse('mouseMoved', x + 10, y + 5, left);
    await mouse('mouseMoved', x + 20, y + 10, left);
    await mouse('mouseReleased', x + 20, y + 10, left);
    // 2000 flow units on 200 pixels.
    expect(component.viewport().x).toBeCloseTo(-200, 0);
    expect(component.viewport().y).toBeCloseTo(-100, 0);
    expect(component.clicks).toEqual([]);
  });

  it('zooms by the wheel, and leaves the canvas alone when it may not', async () => {
    const { component, fixture, svg } = await show();
    const turn = async () => {
      const heard = new Promise((resolve) => {
        window.addEventListener('wheel', resolve, { once: true });
      });
      await mouse('mouseWheel', svg.left + 60, svg.top + 50, { deltaX: 0, deltaY: -100 });
      await heard;
    };
    await turn();
    const { zoom } = component.viewport();
    expect(zoom).toBeCloseTo(2 ** 0.2, 5);
    component.active.set(false);
    await fixture.whenStable();
    await turn();
    expect(component.viewport().zoom).toBe(zoom);
  });

  it('tells the place of a click in the flow, and the node', async () => {
    const { component, element, second } = await show();
    const { left: x, top: y, width, height } = second.getBoundingClientRect();
    await mouse('mouseMoved', x + width / 2, y + height / 2);
    await mouse('mousePressed', x + width / 2, y + height / 2, left);
    await mouse('mouseReleased', x + width / 2, y + height / 2, { ...left, buttons: 0 });
    expect(component.nodeClicks).toEqual(['b']);
    const [click] = component.clicks;
    if (!click) throw new Error('There was no click.');
    // The browser converts the point the same way, which is what upstream asks it for. The coordinates of a
    // click are whole pixels, so the place is only near the centre of the node.
    const svg = element('.angular-flow__minimap-svg') as Element as SVGSVGElement;
    const { clientX, clientY } = click.event;
    const expected = new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM()?.inverse());
    expect(click.position.x).toBeCloseTo(expected.x, 1);
    expect(click.position.y).toBeCloseTo(expected.y, 1);
    expect(Math.hypot(expected.x - 1950, expected.y - 1020)).toBeLessThan(20);
  });
});

describe('the keyboard on <wl-minimap>', () => {
  @Component({
    imports: [MiniMap, Styles, Wireloom],
    template: `
      <app-styles />
      <div style="width: 360px; height: 400px">
        <wire-loom [nodes]="nodes" [(viewport)]="viewport" [disableKeyboardA11y]="silent()">
          <wl-minimap [pannable]="pannable()" [inversePan]="true" />
          <wl-minimap position="top-left" pannable />
        </wire-loom>
      </div>
    `,
  })
  class Page {
    readonly nodes = [testNode('a', 0, 0, { selected: true }), testNode('b', 1900, 1000)];
    readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
    readonly pannable = signal(true);
    readonly silent = signal(false);
  }

  it('moves the view by the arrow keys, further with Shift, and nothing else', async () => {
    const { component, element, fixture } = await render(Page);
    const svg = element('.angular-flow__minimap-svg');
    expect([svg.getAttribute('tabindex'), svg.getAttribute('aria-keyshortcuts')]).toEqual([
      '0',
      'ArrowUp ArrowDown ArrowLeft ArrowRight',
    ]);
    svg.focus();
    const press = async (keys: string) => {
      await userEvent.keyboard(keys);
      await fixture.whenStable();
      return [component.viewport().x, component.viewport().y];
    };
    expect(await press('{ArrowRight}')).toEqual([-50, 0]);
    expect(await press('{ArrowDown}')).toEqual([-50, -50]);
    expect(await press('{Shift>}{ArrowLeft}{/Shift}')).toEqual([150, -50]);
    expect(await press('{ArrowUp}')).toEqual([150, 0]);
    // The selected node has not moved.
    expect(element('[data-id="a"]').style.transform).toContain('0px');
    expect(getComputedStyle(svg).outlineStyle).toBe('solid');
  });

  it('is out of the tab order when it cannot be panned, or with disableKeyboardA11y', async () => {
    const { component, element, fixture } = await render(Page);
    const svg = element('.angular-flow__minimap-svg');
    component.pannable.set(false);
    await fixture.whenStable();
    expect([svg.hasAttribute('tabindex'), svg.hasAttribute('aria-keyshortcuts')]).toEqual([false, false]);
    component.pannable.set(true);
    component.silent.set(true);
    await fixture.whenStable();
    expect(svg.hasAttribute('tabindex')).toBe(false);
  });
});

describe('ten thousand nodes', () => {
  const renders = new RenderCounter();
  const nothing = () => undefined;
  // Measurements would arrive while the changes are counted.
  const unmeasured = {
    provide: FlowMeasurer,
    useValue: fake(FlowMeasurer, {
      observeNode: () => nothing,
      observeContainer: () => nothing,
      request: nothing,
      flush: nothing,
      containerRect: () => null,
    }),
  };

  @Component({ selector: 'g[appCounted]', template: '{{ x() }}{{ renders.count(id()) }}' })
  class Counted {
    protected readonly renders = renders;
    readonly id = input.required<string>();
    readonly x = input.required<number>();
  }
  let nodes: NodesState;
  let viewport: ViewportState;
  @Component({ selector: 'app-probe', template: '' })
  class Probe {
    constructor() {
      nodes = inject(NodesState);
      viewport = inject(ViewportState);
    }
  }
  @Component({
    imports: [MiniMap, Probe, Wireloom],
    template: `<wire-loom [defaultNodes]="nodes" onlyRenderVisibleElements
      ><app-probe /><wl-minimap /><wl-minimap id="custom" [nodeComponent]="Counted"
    /></wire-loom>`,
  })
  class Page {
    protected readonly Counted = Counted;
    protected readonly nodes = gridNodes(10_000);
  }

  it('run one shape when one node moves, and none when the flow is panned', { timeout: 60_000 }, async () => {
    const { element, fixture, host } = await render(Page, [{ provide: FLOW_OVERRIDES, useValue: [unmeasured] }]);
    viewport.setSize({ width: 600, height: 400 });
    await fixture.whenStable();
    expect(host.querySelectorAll('wl-minimap .angular-flow__minimap-node')).toHaveLength(10_000);
    const changed: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changed.push(...records));
    observer.observe(element('wl-minimap'), { attributes: true, childList: true, subtree: true });
    const take = () => {
      changed.push(...observer.takeRecords());
      return changed.splice(0);
    };
    renders.take();

    nodes.updateNode('n5001', { position: { x: 203, y: 50_004 } });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n5001: 1 });
    const shape = host.querySelectorAll('wl-minimap .angular-flow__minimap-node')[5001];
    const touched = take();
    expect(new Set(touched.map(({ target }) => target))).toEqual(new Set([shape]));
    expect(touched.map(({ attributeName }) => attributeName).sort()).toEqual(['x', 'y']);

    // Inside of what the nodes cover, so the picture stays and the hole in the mask moves.
    void viewport.setViewport({ x: -300, y: -2000, zoom: 1 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({});
    expect(take().map(({ target, attributeName }) => [target, attributeName])).toEqual([
      [element('wl-minimap .angular-flow__minimap-mask'), 'd'],
    ]);
    observer.disconnect();
  });
});

describe('hydration', () => {
  @Component({ selector: 'g[appDot]', template: '<svg:circle [attr.cx]="x()" r="9" />' })
  class Dot {
    readonly x = input.required<number>();
  }
  @Component({
    selector: 'app-root',
    imports: [MiniMap, MiniMapNodeTemplate, Styles, Wireloom],
    template: `
      <app-styles />
      <wire-loom id="flow" style="width: 600px; height: 400px" [nodes]="nodes">
        <wl-minimap pannable zoomable />
        <wl-minimap position="top-left" [nodeComponent]="Dot" />
        <wl-minimap position="top-right">
          <ng-template wlMiniMapNode let-x="x"><svg:path [attr.d]="'M0,0 L9,' + x" /></ng-template>
        </wl-minimap>
      </wire-loom>
    `,
  })
  class Page {
    protected readonly Dot = Dot;
    protected readonly nodes: Node[] = [
      testNode('a', 0, 0),
      testNode('b', 900, 700, { selected: true }),
      testNode('hidden', 0, 0, { hidden: true }),
    ];
  }

  it('reports nothing and keeps every element and every shape', async () => {
    const all = [provideClientHydration(), { provide: APP_ID, useValue: 'minimaps' }];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...all] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('wl-minimap, wl-minimap *')];
    const drawn = 'wl-minimap title, wl-minimap rect, wl-minimap circle, wl-minimap g > path';
    const shapes = () => [...document.querySelectorAll(drawn)].map(({ outerHTML }) => outerHTML);
    const [server, sent] = [elements(), shapes()];
    expect(document.querySelectorAll('wl-minimap rect.angular-flow__minimap-node')).toHaveLength(2);
    expect(document.querySelectorAll('wl-minimap circle')).toHaveLength(2);
    expect(document.querySelectorAll('wl-minimap g > path')).toHaveLength(2);
    expect(document.querySelector('[ngh]')).not.toBeNull();

    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    for (const minimap of document.querySelectorAll('wl-minimap'))
      observer.observe(minimap, { childList: true, subtree: true });
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers: all });
    await app.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();
    for (const spy of reported) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }

    expect(document.querySelector('[ngh]')).toBeNull();
    expect(elements()).toHaveLength(server.length);
    expect(elements().filter((element, index) => element !== server[index])).toEqual([]);
    const moved = changes.flatMap(({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes]);
    expect(moved.filter(({ nodeType }) => nodeType === 1)).toEqual([]);
    expect(shapes()).toEqual(sent);
    for (const inside of document.querySelectorAll('wl-minimap svg *'))
      expect(inside.namespaceURI).toBe('http://www.w3.org/2000/svg');
    app.destroy();
  });
});
