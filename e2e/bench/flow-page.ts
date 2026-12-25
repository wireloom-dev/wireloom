import { expect, type Browser, type CDPSession, type Locator, type Page } from '@playwright/test';
import { PANE, middleOf, type GraphKind, type View } from '../../apps/bench/src/shared/graph';
import type { Feature } from '../../apps/bench/src/features/names';
import type { Action } from '../../apps/bench/src/shared/page';
import type { StepInput, Until } from '../../apps/bench/src/shared/recorder';

export const LIBRARIES = ['wireloom', 'react-flow'] as const;
export type Library = (typeof LIBRARIES)[number];

const CLASS_PREFIX: Record<Library, string> = { wireloom: 'angular-flow', 'react-flow': 'react-flow' };
/** The height of the buttons above the pane. */
const TOOLBAR = 40;
/** Longer than any step takes. */
const STEP_TIMEOUT = 120_000;

/**
 * What was measured in one page, in milliseconds.
 *
 * `frame` and `paints` are not the same: a library may answer an event one frame later. That does not make its
 * frames longer, but the person waits for it.
 */
export interface Sample {
  /**
   * What one step costs the main thread: script, style, layout, paint and garbage collection, in processor time.
   * While a pointer moves there is one step per frame, so the frame rate cannot be higher than this allows.
   */
  readonly frame: number;
  /** The JavaScript in it. */
  readonly script: number;
  /** Each step from the input event until its result is painted, on the clock on the wall. */
  readonly paints: readonly number[];
  /** The frames of all steps that were painted with the new nodes there, but hidden: they wait for their size. */
  readonly hiddenFrames: number;
  /** The heap after a garbage collection, in bytes. */
  readonly heap: number;
  /** All event listeners of the page, after a garbage collection. */
  readonly listeners: number;
  /** All DOM nodes of the page, and those nobody shows any more, after a garbage collection. */
  readonly domNodes: number;
  /** Only the leak check has it. */
  readonly left?: Leftover;
}

/** What one destroyed flow left behind, after a garbage collection. */
export interface Leftover {
  readonly bytes: number;
  readonly domNodes: number;
  readonly listeners: number;
}

export interface FlowPageOptions {
  readonly library: Library;
  readonly size: number;
  readonly graph: GraphKind;
  readonly view: View;
  readonly edges: string;
  /** Whether only the nodes and edges in view are rendered. */
  readonly culled?: boolean;
  /** An opt-in feature (apps/bench/src/features/names.ts). The page is another one then, with `none` too. */
  readonly feature?: Feature;
  /** Whether a step is over in the frame in which React Flow has measured its nodes, not one later (recorder.ts). */
  readonly afterObservers?: boolean;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * One of the two applications in a page of its own. Everything a person does goes through the mouse and the keyboard.
 *
 * Nodes are found by class and id, the same in both. Nothing here knows how edges are drawn.
 */
export class FlowPage {
  private readonly steps: number[] = [];
  private onStep: () => void = () => undefined;

  private constructor(
    readonly page: Page,
    readonly options: FlowPageOptions,
    private readonly protocol: CDPSession,
  ) {
    protocol.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (name !== 'benchStep') return;
      this.steps.push(Number(payload));
      this.onStep();
    });
  }

  static async open(browser: Browser, origin: string, options: FlowPageOptions): Promise<FlowPage> {
    const { library, size, graph, view, edges, culled = false, feature } = options;
    const context = await browser.newContext({
      viewport: { width: PANE.width, height: PANE.height + TOOLBAR },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const query = new URLSearchParams({ size: String(size), graph, view, edges, culled: String(culled) });
    if (feature) query.set('feature', feature);
    await page.goto(`${origin}${library}${feature ? '-features' : ''}/?${query.toString()}`);
    await expect(page.getByRole('button', { name: 'Mount' })).toBeVisible();
    const protocol = await context.newCDPSession(page);
    const flow = new FlowPage(page, options, protocol);
    // The page tells when a step is over by calling this. Asking it after every step would be work for its main thread.
    await protocol.send('Runtime.enable');
    await protocol.send('Runtime.addBinding', { name: 'benchStep' });
    // In processor time, another program on the machine changes the numbers less.
    await protocol.send('Performance.enable', { timeDomain: 'threadTicks' });
    return flow;
  }

  async close(): Promise<void> {
    await this.page.context().close();
  }

  /** The selector of a class of the library, given without its prefix. */
  selector(name: string): string {
    return `.${CLASS_PREFIX[this.options.library]}__${name}`;
  }

  nodeSelector(id: string): string {
    return `${this.selector('node')}[data-id="${id}"]`;
  }

  node(id: string): Locator {
    return this.page.locator(this.nodeSelector(id));
  }

  async selectedNodes(): Promise<number> {
    return this.page.locator(`${this.selector('node')}.selected`).count();
  }

  /** Where an element is on the page. */
  async box(element: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
    const box = await element.boundingBox();
    if (!box) throw new Error(`${element.toString()} is not visible.`);
    return box;
  }

  async centre(element: Locator): Promise<Point> {
    const { x, y, width, height } = await this.box(element);
    return { x: x + width / 2, y: y + height / 2 };
  }

  /** A point of the pane, on the page. */
  inPane({ x, y }: Point): Point {
    return { x, y: y + TOOLBAR };
  }

  async press(action: Action): Promise<void> {
    const button = await this.centre(this.page.locator(`[data-action="${action}"]`));
    await this.page.mouse.click(button.x, button.y);
  }

  /** Every node of a document is there, and the last one is visible. Of a culled flow, the one in the middle. */
  shown(document: 'a' | 'b'): Until {
    const { size, culled = false } = this.options;
    if (culled) {
      const middle = this.nodeSelector(`${document}-${String(middleOf(size))}`);
      return { count: 1, of: middle, visible: middle };
    }
    const last = this.nodeSelector(`${document}-${String(size - 1)}`);
    return { count: size, of: this.selector('node'), visible: last };
  }

  /** There is no node. */
  gone(): Until {
    return { count: 0, of: this.selector('node') };
  }

  /** Shows the flow and waits until every node is measured and painted. */
  async mount(): Promise<void> {
    await this.repeat(
      'click',
      1,
      () => this.shown('a'),
      () => this.press('mount'),
    );
  }

  /**
   * Does something several times, each time when the result of the last one is painted.
   *
   * @param input - the event a step begins with
   * @param count - how many steps
   * @param until - when a step is over. One object for all steps costs the page less than one for each
   * @param step - causes that event
   * @returns the milliseconds of each step
   */
  async repeat(
    input: StepInput,
    count: number,
    until: Until | ((index: number) => Until),
    step: (index: number) => Promise<void>,
  ): Promise<number[]> {
    this.steps.length = 0;
    if (typeof until !== 'function') await this.record(input, until);
    for (let index = 0; index < count; index++) {
      if (typeof until === 'function') await this.record(input, until(index));
      const over = this.nextStep(index);
      await step(index);
      await over;
    }
    return [...this.steps];
  }

  /** `repeat`, with the processor time and the memory it takes. */
  async measure(...work: Parameters<FlowPage['repeat']>): Promise<Sample> {
    return this.sampled(() => this.repeat(...work));
  }

  /**
   * The same for something that moves by itself once a button is pressed. A step is a frame that shows a node in
   * another place, and `paints` are the times between two of them.
   *
   * @param action - the button
   * @param id - the node to look at
   */
  async measureFrames(action: Action, id: string): Promise<Sample> {
    return this.sampled(async () => {
      const frames = this.page.evaluate((selector) => window.benchFrames(selector), this.nodeSelector(id));
      await this.press(action);
      return frames;
    });
  }

  /**
   * What the main thread does while something goes on, whatever it is.
   *
   * @returns processor milliseconds
   */
  async busy(work: () => Promise<unknown>): Promise<number> {
    const before = await this.metrics();
    await work();
    const after = await this.metrics();
    return (after('TaskDuration') - before('TaskDuration')) * 1000;
  }

  private async sampled(work: () => Promise<number[]>): Promise<Sample> {
    // The garbage of what came before is not part of the scenario.
    await this.collectGarbage();
    const hiddenFrames = (): Promise<number> => this.page.evaluate(() => window.benchHidden);
    const hiddenBefore = await hiddenFrames();
    const before = await this.metrics();
    const paints = await work();
    const after = await this.metrics();
    const perStep = (name: string): number => ((after(name) - before(name)) * 1000) / paints.length;
    await this.collectGarbage();
    const rest = await this.metrics();
    return {
      frame: perStep('TaskDuration'),
      script: perStep('ScriptDuration'),
      paints,
      hiddenFrames: (await hiddenFrames()) - hiddenBefore,
      heap: rest('JSHeapUsedSize'),
      listeners: rest('JSEventListeners'),
      domNodes: rest('Nodes'),
    };
  }

  private async record(input: StepInput, until: Until): Promise<void> {
    await this.page.evaluate(
      ([event, state, afterObservers]) => {
        window.benchRecord(event, state, afterObservers);
      },
      [input, until, this.options.afterObservers ?? false] as const,
    );
  }

  /** Resolves when there is one step more than `done`. */
  private nextStep(done: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Step ${String(done + 1)} never showed what it should.`));
      }, STEP_TIMEOUT);
      this.onStep = () => {
        clearTimeout(timeout);
        resolve();
      };
    });
  }

  private async collectGarbage(): Promise<void> {
    // Twice, because what a finaliser lets go of is only collected the next time.
    await this.protocol.send('HeapProfiler.collectGarbage');
    await this.protocol.send('HeapProfiler.collectGarbage');
  }

  private async metrics(): Promise<(name: string) => number> {
    const { metrics } = await this.protocol.send('Performance.getMetrics');
    const values = new Map(metrics.map(({ name, value }) => [name, value]));
    return (name) => {
      const value = values.get(name);
      if (value === undefined) throw new Error(`Chromium has no metric "${name}".`);
      return value;
    };
  }
}
