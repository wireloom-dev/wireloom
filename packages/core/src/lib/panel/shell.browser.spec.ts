// The panel, the attribution and the colour mode in a real browser: where the stylesheet puts them, what the
// mouse and the wheel of the browser itself do over them, and what hydration keeps.
import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { ColorMode, PanelPosition } from '@wireloom/kernel';
import {
  ViewportState,
  WlFlow,
  gesturePriorities,
  provideWireloom,
  withGestures,
  type FlowGesture,
  type GestureClaim,
} from '@wireloom/primitives';
import { cdp } from 'vitest/browser';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { ViewportPortal } from '../portals';
import { Panel } from './index';

let marquees = 0;
/** Counts the marquees that start. It takes the place of the one of WP-140. */
class Marquee implements FlowGesture {
  readonly name = 'marquee';
  readonly priority = gesturePriorities.marquee;
  recognize(): GestureClaim {
    return {
      threshold: { distance: 1 },
      start: () => {
        marquees += 1;
        return { move: () => undefined, end: () => undefined, cancel: () => undefined };
      },
    };
  }
}

@Component({
  selector: 'app-root',
  imports: [Panel, ViewportPortal, Wireloom],
  template: `
    <div style="width: 360px; height: 400px">
      <wire-loom [forceColorMode]="mode()" [panOnDrag]="panOnDrag()" [selectionOnDrag]="!panOnDrag()">
        @for (position of positions; track position) {
          <wl-panel [position]="position"><div class="box"></div></wl-panel>
        }
        <wl-viewport-portal><wl-panel id="inside" style="left: 100px; top: 100px">inside</wl-panel></wl-viewport-portal>
      </wire-loom>
    </div>
  `,
  // Content of the viewport gets the pointer only when it asks for it, as upstream.
  styles: '.box, #inside { width: 40px; height: 20px; } #inside { pointer-events: all; }',
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly positions: PanelPosition[] = [
    'top-left',
    'top-center',
    'top-right',
    'bottom-left',
    'bottom-center',
    'center-left',
    'center-right',
  ];
  readonly mode = signal<ColorMode | undefined>(undefined);
  readonly panOnDrag = signal(true);
  readonly state = viewChild.required(WlFlow, { read: ViewportState });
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
const mouse = (type: string, x: number, y: number, more: object = {}) =>
  protocol().send('Input.dispatchMouseEvent', { type, ...toPage(x, y), button: 'none', ...more });
const left = { button: 'left', buttons: 1, clickCount: 1 };

async function show() {
  marquees = 0;
  const rendered = await render(Page, [provideWireloom(withGestures(Marquee))]);
  const { component, element } = rendered;
  await vi.waitFor(() => {
    expect(component.state().initialized()).toBe(true);
  });
  const middleOf = (selector: string): [number, number] => {
    const { x, y, width, height } = element(selector).getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  };
  const dragFrom = async ([x, y]: [number, number]) => {
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, left);
    await mouse('mouseMoved', x + 20, y + 20, left);
    await mouse('mouseMoved', x + 40, y + 30, left);
    await mouse('mouseReleased', x + 40, y + 30, left);
  };
  /** Resolves when the page has heard the wheel, so that "nothing moved" is not only "nothing yet". */
  const wheelAt = async ([x, y]: [number, number]) => {
    const heard = new Promise((resolve) => {
      window.addEventListener('wheel', resolve, { once: true });
    });
    await mouse('mouseWheel', x, y, { deltaX: 0, deltaY: -100 });
    await heard;
  };
  const { x, y } = element('wire-loom').getBoundingClientRect();
  const pane: [number, number] = [x + 250, y + 150];
  return { ...rendered, middleOf, dragFrom, wheelAt, pane, viewport: () => component.state().viewport() };
}

const start = { x: 0, y: 0, zoom: 1 };

describe('what is only read aloud', () => {
  it('takes no place and is not seen, without a style attribute a strict policy would refuse', async () => {
    const { element } = await show();
    const region = element('[aria-live]');
    expect([region.offsetWidth, region.offsetHeight, getComputedStyle(region).clipPath]).toEqual([1, 1, 'inset(100%)']);
    const description = element('[id^="angular-flow__node-desc"]');
    expect(description.textContent.trim()).not.toBe('');
    expect(description.getClientRects()).toHaveLength(0);
    expect([region, description].map((each) => each.hasAttribute('style'))).toEqual([false, false]);
  });
});

describe('a panel in a browser', () => {
  afterEach(async () => {
    await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
  });

  it('is at its side or corner, over the canvas', async () => {
    const { element, host } = await show();
    const flow = element('wire-loom').getBoundingClientRect();
    const middles = Array.from(host.querySelectorAll('.box'), (box) => {
      const { x, y, width, height } = box.getBoundingClientRect();
      expect(document.elementFromPoint(x + width / 2, y + height / 2)).toBe(box);
      return [x + width / 2 - flow.x, y + height / 2 - flow.y].map(Math.round);
    });
    // 15 pixels from the side and half of 40 by 20.
    const [near, far, bottom] = [35, 325, 375];
    expect(middles).toEqual([
      [near, 25],
      [180, 25],
      [far, 25],
      [near, bottom],
      [180, bottom],
      [near, 200],
      [far, 200],
    ]);
  });

  // In the viewport a panel has the pane behind it, so only the registration tells them apart.
  it.each(['.box', '#inside'])('does not pan, draw a marquee or zoom: %s', async (selector) => {
    const { component, fixture, middleOf, dragFrom, wheelAt, pane, viewport } = await show();
    await dragFrom(middleOf(selector));
    await wheelAt(middleOf(selector));
    component.panOnDrag.set(false);
    await fixture.whenStable();
    await dragFrom(middleOf(selector));
    expect([viewport(), marquees]).toEqual([start, 0]);

    // The same beside the panel does all of it.
    await dragFrom(pane);
    expect(marquees).toBe(1);
    component.panOnDrag.set(true);
    await fixture.whenStable();
    await dragFrom(pane);
    expect(viewport()).not.toEqual(start);
    await wheelAt(pane);
    await vi.waitFor(() => {
      expect(viewport().zoom).toBeGreaterThan(1.1);
    });
  });
});

describe('the colours of a flow in a browser', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('follow the page, unless they are forced', async () => {
    const { component, element, fixture } = await show();
    const scheme = async (page: string, mode: ColorMode | undefined) => {
      document.documentElement.setAttribute('data-theme', page);
      component.mode.set(mode);
      await fixture.whenStable();
      return getComputedStyle(element('wire-loom')).colorScheme;
    };
    expect(await scheme('dark', undefined)).toBe('dark');
    expect(await scheme('light', undefined)).toBe('light');
    expect(await scheme('light', 'dark')).toBe('dark');
    expect(await scheme('dark', 'light')).toBe('light');
  });
});

const providers = [provideClientHydration()];

describe('hydration of the shell', () => {
  it('reports nothing, and keeps every element and its classes', async () => {
    @Component({
      selector: 'app-root',
      imports: [Panel, Wireloom],
      template: `
        <wire-loom forceColorMode="dark" attributionPosition="top-center" style="height: 300px">
          <wl-panel position="center-right">tools</wl-panel>
        </wire-loom>
      `,
      styleUrl: '../../../styles/style.css',
      encapsulation: ViewEncapsulation.None,
    })
    class Forced {}
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Forced, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('app-root, app-root *')];
    const server = elements();
    const classes = () =>
      ['wire-loom', 'wl-panel', '.angular-flow__attribution'].map((selector) =>
        [...(document.querySelector(selector)?.classList ?? [])].sort().join(' '),
      );
    const expected = [
      'angular-flow dark wl-flow',
      'angular-flow__panel center right',
      'angular-flow__attribution angular-flow__panel center top',
    ];
    expect(classes()).toEqual(expected);
    expect(document.querySelector('[ngh]')).not.toBeNull();

    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Forced, { providers });
    await app.whenStable();
    expect(document.querySelector('[ngh]')).toBeNull();
    const now = elements();
    expect(now.length).toBe(server.length);
    expect(now.filter((element, index) => element !== server[index])).toEqual([]);
    expect(classes()).toEqual(expected);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();
    app.destroy();
  });
});
