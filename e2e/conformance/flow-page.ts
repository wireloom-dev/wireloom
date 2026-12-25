import type { Browser, CDPSession, Page } from '@playwright/test';
import type { Frame, HandleState } from '../../apps/reference/src/shared/probe';
import type { Settings, XY } from '../../apps/reference/src/shared/settings';
import { installClock } from './page-clock';
import type { Input, Place } from './scenario';

export type Library = 'react-flow' | 'wireloom';

const CLASS_PREFIX = { 'react-flow': 'react-flow', wireloom: 'angular-flow' } as const;

/** The size of the window at the start. */
export const WINDOW = { width: 1000, height: 640 };

/** React Flow draws a drag one frame after the pointer event; with two, both have settled. */
const FRAMES_PER_INPUT = 2;

export interface FlowPageOptions {
  readonly library: Library;
  readonly page: string;
  readonly settings: Settings;
  readonly touch: boolean;
}

/**
 * One of the two applications in a window of its own.
 *
 * Input is real and time is not, see `installClock`.
 */
export class FlowPage {
  /** What the page wrote to the console as an error. */
  readonly errors: string[] = [];

  private constructor(
    readonly page: Page,
    readonly library: Library,
    private readonly protocol: CDPSession,
  ) {
    page.on('pageerror', (error) => this.errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  static async open(browser: Browser, origin: string, options: FlowPageOptions): Promise<FlowPage> {
    const { library, settings, touch } = options;
    const context = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: 1, hasTouch: touch });
    const page = await context.newPage();
    const flow = new FlowPage(page, library, await context.newCDPSession(page));
    await page.addInitScript(installClock);
    const query = new URLSearchParams({ page: options.page, settings: JSON.stringify(settings) });
    await page.goto(`${origin}${library}/index.html?${query.toString()}`);
    await flow.waitUntilReady();
    // On Linux the pointer is in the corner of a new window, and so over the pane before the first input.
    await page.mouse.move(-1, -1);
    return flow;
  }

  async close(): Promise<void> {
    await this.page.context().close();
  }

  /** The state, and what happened since the last look, after some frames. */
  look(frames = 0): Promise<Frame> {
    return this.page.evaluate(async (frames) => {
      if (frames > 0) await window.pageClock?.run(frames);
      return window.conformance.look();
    }, frames);
  }

  handles(): Promise<readonly HandleState[]> {
    return this.page.evaluate(() => window.conformance.handles());
  }

  /** Does something, lets it settle and looks. */
  async send(input: Input): Promise<Frame> {
    await this.perform(input);
    return this.look(input.type === 'rest' ? input.frames : FRAMES_PER_INPUT);
  }

  /** Where a place is, in whole pixels; `null` when it is not on the page. */
  async find(place: Exclude<Place, { move: unknown }>): Promise<XY | null> {
    if ('x' in place) return place;
    const [selector, onLine] = this.selectorOf(place);
    const found = await this.page.evaluate(
      ([selector, onLine]) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        if (onLine && element instanceof SVGPathElement) {
          const middle = element.getPointAtLength(element.getTotalLength() / 2);
          const { x, y } = middle.matrixTransform(element.getScreenCTM() ?? undefined);
          return { x, y };
        }
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      },
      [selector, onLine] as const,
    );
    if (!found) return null;
    const [dx, dy] = place.by ?? [0, 0];
    return { x: Math.round(found.x + dx), y: Math.round(found.y + dy) };
  }

  /** The nearest point in the window. */
  inside({ x, y }: XY): XY {
    const { width, height } = this.page.viewportSize() ?? WINDOW;
    return { x: Math.min(Math.max(x, 1), width - 2), y: Math.min(Math.max(y, 1), height - 2) };
  }

  private selectorOf(place: Exclude<Place, { move: unknown } | { x: number }>): [selector: string, onLine: boolean] {
    const prefix = `.${CLASS_PREFIX[this.library]}__`;
    if ('node' in place) return [`${prefix}node[data-id="${place.node}"]`, false];
    if ('handle' in place) {
      const id = place.id === undefined ? '' : `[data-handleid="${place.id}"]`;
      return [`${prefix}node[data-id="${place.handle}"] ${prefix}handle.${place.type}${id}`, false];
    }
    if ('edge' in place) return [`${prefix}edge[data-id="${place.edge}"] ${prefix}edge-path`, true];
    if ('anchor' in place) return [`${prefix}edge[data-id="${place.anchor}"] ${prefix}edgeupdater-${place.end}`, false];
    if ('resize' in place) {
      return [`${prefix}node[data-id="${place.resize}"] ${prefix}resize-control${place.control}`, false];
    }
    const parts = {
      minimap: 'minimap-svg',
      selection: 'nodesselection-rect',
      zoomin: 'controls-zoomin',
      zoomout: 'controls-zoomout',
      fitview: 'controls-fitview',
    };
    return [prefix + parts[place.part], false];
  }

  private async perform(input: Input): Promise<void> {
    const { mouse, keyboard } = this.page;
    switch (input.type) {
      case 'move':
        return mouse.move(input.x, input.y);
      case 'down':
      case 'up':
        return mouse[input.type]({ button: input.button, clickCount: input.clicks });
      case 'wheel':
        if (!input.pinch) return mouse.wheel(input.dx, input.dy);
        await this.protocol.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x: input.x,
          y: input.y,
          deltaX: input.dx,
          deltaY: input.dy,
          modifiers: 2,
        });
        return;
      case 'touch': {
        const touchPoints = input.points.map(({ x, y }, id) => ({ x, y, id }));
        const type = touchPoints.length === 0 ? 'touchEnd' : this.touching ? 'touchMove' : 'touchStart';
        this.touching = touchPoints.length > 0;
        await this.protocol.send('Input.dispatchTouchEvent', { type, touchPoints });
        return;
      }
      case 'keydown':
        return keyboard.down(input.key);
      case 'keyup':
        return keyboard.up(input.key);
      case 'viewport':
        return this.page.setViewportSize({ width: input.width, height: input.height });
      case 'options':
        return this.page.evaluate((settings) => {
          window.conformance.set(settings);
        }, input.settings);
      case 'call':
        return this.page.evaluate((call) => {
          window.conformance.call(call);
        }, input.call);
      case 'rest':
        return;
    }
  }
  private touching = false;

  private async waitUntilReady(): Promise<void> {
    const ready = await this.page.evaluate(async () => {
      for (let attempt = 0; attempt < 60; attempt++) {
        await window.pageClock?.run(1);
        if ('conformance' in window && window.conformance.ready()) return true;
      }
      return false;
    });
    if (ready) return;
    throw new Error(`The ${this.library} page did not start. ${this.errors.join('\n')}`);
  }
}
