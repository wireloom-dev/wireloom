// Selecting in a real browser, with its own mouse and fingers (Chrome DevTools Protocol), on markup of an
// application with nothing but primitives.css.
import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Node } from '@wireloom/kernel';
import { cdp } from 'vitest/browser';
import { SelectionState, ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { WlNodeView } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { WlPane } from '../pane';
import { WlViewport } from '../viewport';
import { WlNodesSelection, WlSelectionBox } from './index';

@Component({
  selector: 'app-canvas',
  imports: [ShownNodes, WlFlow, WlNodeView, WlNodesSelection, WlPane, WlSelectionBox, WlViewport],
  template: `
    <!-- The frame of a test is 414 pixels wide. -->
    <div style="width: 360px; height: 400px; margin: 30px 0 0 40px">
      <section
        wlFlow
        [(appNodes)]="nodes"
        [panOnDrag]="panOnDrag()"
        [selectionOnDrag]="true"
        [nodeDragThreshold]="threshold()"
        [selectionMode]="'partial'"
        (nodeClick)="told.push('node click ' + $event.node.id)"
        (paneClick)="told.push('pane click')"
        (paneContextMenu)="$event.preventDefault(); told.push('pane menu')"
        (selectionStart)="told.push('start')"
        (selectionEnd)="told.push('end')"
        (selectionClick)="told.push('selection click ' + $event.nodes.length)"
        (selectionContextMenu)="$event.event.preventDefault(); told.push('selection menu ' + $event.nodes.length)"
      >
        <div wlPane>
          <div wlViewport>
            <article wlNodeView id="a">a</article>
            <article wlNodeView id="b">b</article>
          </div>
          <div wlSelectionBox [hidden]="!selection().rect()"></div>
          @if (selection().boxActive()) {
            <div wlNodesSelection></div>
          }
        </div>
      </section>
    </div>
  `,
  // The stacking is the application's, as in every headless flow.
  styles: 'article { width: 100px; height: 60px } .wl-nodes-selection, .wl-selection-box { z-index: 3 }',
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Canvas {
  readonly nodes = signal<readonly Node[]>([
    { id: 'a', position: { x: 50, y: 50 }, data: {} },
    { id: 'b', position: { x: 200, y: 50 }, data: {} },
  ]);
  readonly panOnDrag = signal<boolean | number[]>([1]);
  readonly threshold = signal(1);
  readonly told: string[] = [];
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
  readonly selection = viewChild.required(WlFlow, { read: SelectionState });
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
const middle = { button: 'middle', buttons: 4, clickCount: 1 };
const right = { button: 'right', buttons: 2, clickCount: 1 };

async function show() {
  const fixture = TestBed.createComponent(Canvas);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const flow = host.querySelector('section')?.getBoundingClientRect() ?? new DOMRect();
  await vi.waitFor(() => {
    const cards = [...host.querySelectorAll('article')];
    expect(cards.map((card) => getComputedStyle(card).visibility)).toEqual(['visible', 'visible']);
  });
  const mouse = (type: string, [x, y]: Point, more: object = {}) =>
    protocol().send('Input.dispatchMouseEvent', {
      type,
      ...toPage(flow.left + x, flow.top + y),
      button: 'none',
      ...more,
    });
  const press = async (button: object, from: Point, ...points: readonly Point[]): Promise<void> => {
    await mouse('mouseMoved', from);
    await mouse('mousePressed', from, button);
    for (const point of points) await mouse('mouseMoved', point, button);
    await fixture.whenStable();
  };
  const drag = async (button: object, from: Point, ...points: readonly Point[]): Promise<void> => {
    await press(button, from, ...points);
    await mouse('mouseReleased', points.at(-1) ?? from, button);
    await fixture.whenStable();
  };
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: readonly Point[]) =>
    protocol().send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ ...toPage(flow.left + x, flow.top + y), id })),
    });
  /** Where an element is on the screen, relative to the flow. */
  const seen = (selector: string): number[] | null => {
    const element = host.querySelector(selector);
    if (!element) return null;
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x - flow.left, y - flow.top, width, height].map(Math.round);
  };
  const component = fixture.componentInstance;
  return { fixture, component, mouse, press, drag, touch, seen, told: () => component.told.splice(0) };
}

afterEach(async () => {
  await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
});

describe('selecting in a browser', () => {
  it('draws the rectangle under the pointer, and leaves a box that is dragged, clicked and closed', async () => {
    const { component, mouse, press, drag, seen, told } = await show();
    // Far enough from the edges, where the canvas would move.
    await press(left, [45, 45], [50, 45], [180, 100]);
    expect(seen('.wl-selection-box')).toEqual([45, 45, 135, 55]);
    expect(component.nodes().map(({ selected }) => Boolean(selected))).toEqual([true, false]);
    await mouse('mouseMoved', [250, 100], left);
    await mouse('mouseReleased', [250, 100], left);
    await vi.waitFor(() => {
      expect(seen('.wl-nodes-selection')).toEqual([50, 50, 250, 60]);
    });
    expect(told()).toEqual(['start', 'end']);
    // Between the nodes there is only the box.
    await drag(left, [175, 80]);
    await drag(right, [175, 80]);
    expect(told()).toEqual(['selection click 2', 'selection menu 2']);
    // The first point only begins the drag.
    await drag(left, [175, 80], [180, 80], [195, 100]);
    expect(component.nodes().map(({ position }) => position)).toEqual([
      { x: 65, y: 70 },
      { x: 215, y: 70 },
    ]);
    expect(seen('.wl-nodes-selection')).toEqual([65, 70, 250, 60]);
    await drag(left, [250, 300]);
    expect([seen('.wl-nodes-selection'), told()]).toEqual([null, ['pane click']]);
    expect(component.nodes().some(({ selected }) => selected)).toBe(false);
  });

  it('keeps the selection when a press on a node comes up beside it', async () => {
    const { component, fixture, drag, told } = await show();
    component.threshold.set(20);
    await fixture.whenStable();
    await drag(left, [100, 80]);
    expect(told()).toEqual(['node click a']);
    await drag(left, [205, 80], [195, 80]);
    expect(told()).toEqual([]);
    expect(component.nodes().map(({ selected }) => Boolean(selected))).toEqual([true, false]);
    // The next press is a press like any other.
    await drag(left, [195, 80]);
    expect(told()).toEqual(['pane click']);
  });

  it('hears of no click after a pan or a marquee that came back to where it began', async () => {
    const { component, drag, told } = await show();
    await drag(left, [250, 300], [255, 300], [250, 300]);
    expect(told()).toEqual(['start', 'end']);
    component.panOnDrag.set(true);
    await drag(left, [250, 300], [255, 300], [250, 300]);
    expect(told()).toEqual([]);
    await drag(left, [250, 300]);
    expect(told()).toEqual(['pane click']);
  });

  it('moves the viewport with the middle button over the box, which stays around the nodes', async () => {
    const { component, drag, seen } = await show();
    await drag(left, [45, 45], [50, 45], [250, 130]);
    await drag(middle, [175, 80], [180, 80], [215, 110]);
    const { x, y } = component.viewport().viewport();
    expect(x).toBeGreaterThan(0);
    expect(seen('.wl-nodes-selection')).toEqual([50 + x, 50 + y, 250, 60].map(Math.round));
  });

  it('scrolls the canvas at the edge, and the rectangle keeps its corner and the pointer', async () => {
    const { component, mouse, press, seen } = await show();
    await press(left, [200, 200], [205, 200], [355, 250]);
    await vi.waitFor(() => {
      expect(component.viewport().viewport().x).toBeLessThan(-100);
    });
    await mouse('mouseMoved', [300, 250], left);
    const { x } = component.viewport().viewport();
    await vi.waitFor(() => {
      expect(seen('.wl-selection-box')).toEqual([200 + x, 200, 100 - x, 50].map(Math.round));
    });
    await mouse('mouseReleased', [300, 250], left);
  });

  it('draws with a finger when nothing pans, and pans with a finger when something does', async () => {
    const { component, fixture, touch, told } = await show();
    const swipe = async () => {
      await touch('touchStart', [300, 200]);
      for (const x of [290, 270, 250, 230]) await touch('touchMove', [x, 200]);
      await touch('touchEnd');
      await fixture.whenStable();
    };
    await swipe();
    expect(told()).toEqual([]);
    expect(component.viewport().viewport().x).toBeLessThan(0);
    component.panOnDrag.set(false);
    await fixture.whenStable();
    const { x } = component.viewport().viewport();
    await swipe();
    expect(told()).toEqual(['start', 'end']);
    expect(component.viewport().viewport().x).toBe(x);
  });

  it('sends one menu for the right button', async () => {
    const { drag, told } = await show();
    await drag(right, [250, 300]);
    expect(told()).toEqual(['pane menu']);
  });
});
