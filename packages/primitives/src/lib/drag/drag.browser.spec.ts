// Dragging in a real browser, with its own mouse and fingers (Chrome DevTools Protocol), on markup of an
// application with nothing but primitives.css.
import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Node } from '@wireloom/kernel';
import { cdp } from 'vitest/browser';
import { ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { WlNoDrag } from '../input';
import { WlNodeView } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { WlViewport } from '../viewport';
import { WlDragHandle } from './index';

@Component({
  selector: 'app-canvas',
  imports: [ShownNodes, WlDragHandle, WlFlow, WlNoDrag, WlNodeView, WlViewport],
  template: `
    <div style="width: 600px; height: 400px; margin: 30px 0 0 40px">
      <section
        wlFlow
        [(appNodes)]="nodes"
        [snapToGrid]="snaps()"
        [snapGrid]="[50, 50]"
        (nodeDragStop)="stopped.push($event.node.id)"
        (nodeClick)="clicked.push($event.node.id)"
      >
        <div wlViewport>
          <article wlNodeView id="a"><button (click)="pressed.push('button')">a</button></article>
          <article wlNodeView id="b"><header wlDragHandle>grip</header></article>
          @if (own()) {
            <article wlNodeView id="c">
              <p style="user-select: text; margin: 0">text</p>
              <button wlNoDrag draggable="true">own</button>
            </article>
          }
        </div>
      </section>
    </div>
    <div style="height: 3000px"></div>
  `,
  styles: 'article { width: 100px; height: 60px } header { height: 20px } button { height: 20px; width: 50px }',
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Canvas {
  readonly nodes = signal<readonly Node[]>([
    { id: 'a', position: { x: 50, y: 50 }, data: {} },
    { id: 'b', position: { x: 300, y: 50 }, data: {} },
  ]);
  /** Shows a node with things the browser drags by itself. */
  readonly own = signal(false);
  readonly snaps = signal(false);
  readonly stopped: string[] = [];
  readonly clicked: string[] = [];
  readonly pressed: string[] = [];
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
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

type Point = readonly [x: number, y: number];
const left = { button: 'left', buttons: 1, clickCount: 1 };

async function show() {
  const fixture = TestBed.createComponent(Canvas);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const flow = host.querySelector('section')?.getBoundingClientRect() ?? new DOMRect();
  const cards = [...host.querySelectorAll('article')];
  await vi.waitFor(() => {
    expect(cards.map((card) => getComputedStyle(card).visibility)).toEqual(['visible', 'visible']);
  });
  const mouse = (type: string, [x, y]: Point, more: object = {}) =>
    protocol().send('Input.dispatchMouseEvent', {
      type,
      ...toPage(flow.left + x, flow.top + y),
      button: 'none',
      ...more,
    });
  /** Presses, visits every point and releases at the last one. */
  const drag = async (from: Point, ...points: readonly Point[]): Promise<void> => {
    await mouse('mouseMoved', from);
    await mouse('mousePressed', from, left);
    for (const point of points) await mouse('mouseMoved', point, left);
    await mouse('mouseReleased', points.at(-1) ?? from, left);
    await fixture.whenStable();
  };
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: readonly Point[]) =>
    protocol().send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ ...toPage(flow.left + x, flow.top + y), id })),
    });
  /** Where the nodes are on the screen, relative to the flow: what the user sees. */
  const seen = (): Point[] =>
    cards.map((card) => {
      const rect = card.getBoundingClientRect();
      return [Math.round(rect.left - flow.left), Math.round(rect.top - flow.top)];
    });
  return { fixture, component: fixture.componentInstance, mouse, drag, touch, seen };
}

afterEach(async () => {
  window.scrollTo(0, 0);
  await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
});

describe('dragging in a browser', () => {
  it('moves a node with the mouse, which is no click', async () => {
    const { component, drag, seen } = await show();
    // The first point only begins the drag.
    await drag([120, 100], [125, 100], [165, 130], [175, 150]);
    expect(seen()).toEqual([
      [100, 100],
      [300, 50],
    ]);
    expect(component.nodes()[0]).toMatchObject({ position: { x: 100, y: 100 }, dragging: false, selected: true });
    expect([component.stopped, component.clicked]).toEqual([['a'], []]);
    expect(component.viewport().viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('that moves nothing is a click on the node', async () => {
    const { component, fixture, drag } = await show();
    component.snaps.set(true);
    await fixture.whenStable();
    await drag([120, 100], [125, 100], [123, 102]);
    expect([component.stopped, component.clicked]).toEqual([['a'], ['a']]);
    expect(component.nodes()[0]?.position).toEqual({ x: 50, y: 50 });
  });

  it('leaves the click to a button in the node, and drags by it as well', async () => {
    const { component, drag, seen } = await show();
    await drag([60, 60]);
    expect([component.pressed, component.stopped]).toEqual([['button'], []]);
    await drag([60, 60], [65, 60], [85, 60]);
    expect([component.pressed, component.stopped]).toEqual([['button'], ['a']]);
    expect(seen()[0]).toEqual([70, 50]);
  });

  it('moves a node with a wlDragHandle by that only', async () => {
    const { drag, seen } = await show();
    await drag([350, 100], [355, 100], [375, 120]);
    expect(seen()[1]).toEqual([300, 50]);
    await drag([350, 60], [355, 60], [375, 80]);
    expect(seen()[1]).toEqual([320, 70]);
  });

  it('keeps the browser from dragging selected text, and leaves it what is draggable in "nodrag"', async () => {
    const { component, fixture, drag } = await show();
    component.nodes.update((nodes) => [...nodes, { id: 'c', position: { x: 50, y: 200 }, data: {} }]);
    component.own.set(true);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).querySelector('p') ?? document.body;
    const started: [string, boolean][] = [];
    const listen = (event: DragEvent): void => {
      started.push([(event.target as Element).nodeName, event.defaultPrevented]);
      // Nothing here ends a drag of the browser.
      event.preventDefault();
    };
    window.addEventListener('dragstart', listen);
    await vi.waitFor(() => {
      expect(getComputedStyle(text).visibility).toBe('visible');
    });
    getSelection()?.selectAllChildren(text);
    await drag([60, 208], [65, 208], [85, 218], [95, 228]);
    expect(started.map(([, prevented]) => prevented)).toEqual([true]);
    expect(component.nodes()[2]).toMatchObject({ position: { x: 80, y: 220 } });

    started.length = 0;
    await drag([90, 250], [95, 250], [115, 260], [125, 270]);
    window.removeEventListener('dragstart', listen);
    expect(started).toEqual([['BUTTON', false]]);
    expect(component.nodes()[2]).toMatchObject({ position: { x: 80, y: 220 } });
  });

  it('pans at the edge as long as the pointer rests there', async () => {
    const { component, mouse, seen } = await show();
    const { viewport } = component.viewport();
    await mouse('mouseMoved', [120, 100]);
    await mouse('mousePressed', [120, 100], left);
    await mouse('mouseMoved', [130, 100], left);
    await mouse('mouseMoved', [590, 100], left);
    await vi.waitFor(() => {
      expect(viewport().x).toBeLessThan(-50);
    });
    // In every frame, the node is still under the pointer.
    const places: Point[] = [];
    for (let i = 0; i < 10; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      places.push(...seen().slice(0, 1));
    }
    expect(places).toEqual(places.map(() => [510, 50]));
    await mouse('mouseReleased', [590, 100], left);
    const { x } = viewport();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(viewport().x).toBe(x);
  });

  it('moves a node with a finger, and the page does not scroll', async () => {
    const { component, touch, seen, fixture } = await show();
    await touch('touchStart', [120, 100]);
    for (const y of [120, 140, 160, 180]) await touch('touchMove', [120, y]);
    await touch('touchEnd');
    await fixture.whenStable();
    expect(component.stopped).toEqual(['a']);
    const [, top] = seen()[0] ?? [];
    expect(top).toBeGreaterThan(90);
    expect([window.scrollY, component.viewport().viewport().y]).toEqual([0, 0]);
  });

  it('moves two nodes with two fingers', async () => {
    const { component, touch, seen, fixture } = await show();
    await touch('touchStart', [120, 100]);
    await touch('touchStart', [120, 100], [350, 60]);
    for (const by of [20, 40, 60, 80]) await touch('touchMove', [120, 100 + by], [350, 60 + by]);
    await touch('touchEnd');
    await fixture.whenStable();
    expect([...component.stopped].sort()).toEqual(['a', 'b']);
    for (const [, top] of seen()) expect(top).toBeGreaterThan(80);
    expect(component.viewport().viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});
