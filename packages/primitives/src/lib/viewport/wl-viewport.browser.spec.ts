// Pan and zoom in a real browser, with the mouse, the wheel and the fingers of the browser itself (Chrome
// DevTools Protocol), on markup of an application with nothing but primitives.css.
// The pane is there for its `touch-action`: without it a pinch zooms the page of the browser as well
// (plan/icr/WP-103-flow-touch-action.md).
import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { cdp } from 'vitest/browser';
import type { Viewport } from '@wireloom/kernel';
import { ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { WlPane } from '../pane';
import { WlViewport } from './index';

@Component({
  selector: 'app-canvas',
  imports: [WlFlow, WlPane, WlViewport],
  template: `
    <div style="width: 600px; height: 400px; margin: 30px 0 0 40px">
      <section
        wlFlow
        [defaultViewport]="{ x: 20, y: 10, zoom: 1 }"
        [panOnScroll]="panOnScroll()"
        [preventScrolling]="preventScrolling()"
        (moveEnd)="ends.push($event.viewport)"
        (paneScroll)="scrolls.push($event)"
        #flow="wlFlow"
      >
        <div wlPane>
          <article wlViewport><b style="position: absolute; left: 100px; top: 100px">here</b></article>
        </div>
      </section>
    </div>
    <div style="height: 3000px"></div>
  `,
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Canvas {
  readonly panOnScroll = signal(false);
  readonly preventScrolling = signal(true);
  readonly ends: Viewport[] = [];
  readonly scrolls: unknown[] = [];
  readonly layer = viewChild.required(WlViewport);
}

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

async function show() {
  const fixture = TestBed.createComponent(Canvas);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const flow = host.querySelector('section');
  const layer = host.querySelector('article');
  if (!flow || !layer) throw new Error('The canvas is not there.');
  const { left, top } = flow.getBoundingClientRect();
  const mouse = (type: string, x: number, y: number, more: object = {}) =>
    protocol().send('Input.dispatchMouseEvent', { type, ...toPage(left + x, top + y), button: 'none', ...more });
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: readonly (readonly [number, number])[]) =>
    protocol().send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ ...toPage(left + x, top + y), id })),
    });
  /** Where the word is on the screen, relative to the flow: what the user sees. */
  const seen = () => {
    const rect = host.querySelector('b')?.getBoundingClientRect() ?? new DOMRect();
    return { x: rect.left - left, y: rect.top - top };
  };
  const viewport = () => fixture.componentInstance.layer().viewport();
  const state = fixture.debugElement.query((debug) => debug.name === 'article').injector.get(ViewportState);
  return { fixture, component: fixture.componentInstance, flow, layer, mouse, touch, seen, viewport, state };
}
const left = { button: 'left', buttons: 1, clickCount: 1 };

afterEach(async () => {
  window.scrollTo(0, 0);
  await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
});

describe('wlViewport in a browser', () => {
  it('starts at its viewport and is dragged with the mouse, one to one', async () => {
    const { mouse, seen, viewport, layer, component, state } = await show();
    expect(seen()).toEqual({ x: 120, y: 110 });
    // Once the browser has measured the flow.
    await vi.waitFor(() => {
      expect(state.initialized()).toBe(true);
    });
    /** What the transform is right after the flow has heard of the move. */
    const written: string[] = [];
    const read = (): void => {
      written.push(layer.style.transform);
    };
    window.addEventListener('pointermove', read);
    await mouse('mouseMoved', 300, 300);
    await mouse('mousePressed', 300, 300, left);
    await mouse('mouseMoved', 330, 290, left);
    await mouse('mouseMoved', 350, 280, left);
    await mouse('mouseReleased', 350, 280, left);
    window.removeEventListener('pointermove', read);
    expect(written.slice(-2)).toEqual(['translate(50px, 0px) scale(1)', 'translate(70px, -10px) scale(1)']);
    expect(viewport()).toEqual({ x: 70, y: -10, zoom: 1 });
    expect(seen()).toEqual({ x: 170, y: 90 });
    expect(component.ends).toHaveLength(1);
  });

  it('zooms around the mouse and keeps the page where it is', async () => {
    const { mouse, seen, viewport } = await show();
    await mouse('mouseMoved', 120, 110);
    await mouse('mouseWheel', 120, 110, { deltaX: 0, deltaY: -100 });
    await vi.waitFor(() => {
      expect(viewport().zoom).toBeGreaterThan(1.1);
    });
    expect(seen().x).toBeCloseTo(120, 1);
    expect(seen().y).toBeCloseTo(110, 1);
    expect(window.scrollY).toBe(0);
  });

  it('pans with the wheel, and leaves it to the page when it is told to', async () => {
    const { mouse, viewport, component, fixture } = await show();
    component.panOnScroll.set(true);
    await fixture.whenStable();
    await mouse('mouseMoved', 200, 200);
    await mouse('mouseWheel', 200, 200, { deltaX: 0, deltaY: 100 });
    await vi.waitFor(() => {
      expect(viewport().y).toBeLessThan(10);
    });
    const { y } = viewport();
    expect(window.scrollY).toBe(0);
    component.panOnScroll.set(false);
    component.preventScrolling.set(false);
    await fixture.whenStable();
    await mouse('mouseWheel', 200, 200, { deltaX: 0, deltaY: 100 });
    await vi.waitFor(() => {
      expect(window.scrollY).toBeGreaterThan(0);
    });
    expect(viewport()).toMatchObject({ y, zoom: 1 });
    expect(component.scrolls.length).toBeGreaterThan(0);
  });

  it('is pinched with two fingers', async () => {
    const { touch, viewport } = await show();
    await touch('touchStart', [200, 200]);
    await touch('touchStart', [200, 200], [300, 200]);
    await touch('touchMove', [150, 200], [350, 200]);
    expect(viewport().zoom).toBeCloseTo(2, 3);
    // The point between the fingers has stayed.
    expect((250 - viewport().x) / viewport().zoom).toBeCloseTo(230, 1);
    await touch('touchEnd');
    // The browser has not zoomed the page as well.
    expect(window.top?.visualViewport?.scale).toBe(1);
  });

  it('zooms with a double click, in a transition of the browser clock', async () => {
    const { mouse, seen, viewport } = await show();
    await mouse('mouseMoved', 120, 110);
    for (const clickCount of [1, 2]) {
      await mouse('mousePressed', 120, 110, { ...left, clickCount });
      await mouse('mouseReleased', 120, 110, { ...left, clickCount });
    }
    await vi.waitFor(() => {
      expect(viewport().zoom).toBe(2);
    });
    expect(seen().x).toBeCloseTo(120, 1);
    expect(seen().y).toBeCloseTo(110, 1);
  });

  it('converts a point of the window, wherever the flow is on the page', async () => {
    const { state, flow } = await show();
    const { left: x, top: y } = flow.getBoundingClientRect();
    expect(state.screenToFlowPosition({ x: x + 120, y: y + 110 })).toEqual({ x: 100, y: 100 });
    expect(state.flowToScreenPosition({ x: 100, y: 100 })).toEqual({ x: x + 120, y: y + 110 });
  });
});

it('hydrates without touching the transform the server has sent', async () => {
  const providers = [provideClientHydration()];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(Canvas, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-canvas></app-canvas></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const layer = document.querySelector('article');
  if (!layer) throw new Error('The server has rendered no viewport.');
  expect(layer.style.transform).toBe('translate(20px, 10px) scale(1)');
  const seen: string[] = [];
  const observer = new MutationObserver(() => seen.push(layer.style.transform));
  observer.observe(layer, { attributes: true, attributeFilter: ['style'] });
  const reported = vi.spyOn(console, 'error');
  const app = await bootstrapApplication(Canvas, { providers });
  await app.whenStable();
  await Promise.resolve();
  observer.disconnect();
  expect(document.querySelector('article')).toBe(layer);
  expect(layer.style.transform).toBe('translate(20px, 10px) scale(1)');
  expect(new Set(seen)).toEqual(new Set());
  expect(reported).not.toHaveBeenCalled();
  app.destroy();
});
