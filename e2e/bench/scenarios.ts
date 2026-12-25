import { expect } from '@playwright/test';
import { PANE, middleOf, type GraphKind, type View } from '../../apps/bench/src/shared/graph';
import type { Until } from '../../apps/bench/src/shared/recorder';
import type { FlowPage, Sample } from './flow-page';

export const SIZES = [100, 1000, 5000, 10_000] as const;

/** Steps before the first measured one: the compiler of the browser has seen the code, the drag has started. */
const WARM_UP = 10;

export interface Scenario {
  readonly name: string;
  readonly title: string;
  readonly graph: GraphKind;
  readonly view: View;
  /** Whether only the nodes and edges in view are rendered. */
  readonly culled?: boolean;
  /** The sizes it runs at, when not at all of them. */
  readonly sizes?: readonly number[];
  /**
   * Does it in a page that shows nothing yet, and fails when the flow did not do what the scenario is about.
   *
   * @param flow - the page
   * @param steps - how many pointer moves to measure; scenarios with expensive steps do fewer
   */
  run(flow: FlowPage, steps: number): Promise<Sample>;
}

/** How far a pointer is after some steps: up and down between 0 and 60 pixels, never twice the same in a row. */
const sway = (step: number): number => 2 * (30 - Math.abs(30 - (step % 60)));

/** Clicks for an amount of moves: they run through all nodes, so there are fewer of them. Always even. */
const clicksFor = (steps: number): number => Math.max(2, 2 * Math.round(steps / 8));

const middle = (flow: FlowPage): string => `a-${String(middleOf(flow.options.size))}`;

interface Drag {
  readonly from: { readonly x: number; readonly y: number };
  /** What changes with every step. */
  readonly until: Until;
  /** Looks at the page while the button is still down, with the distance of the pointer. */
  readonly check: (distance: number) => Promise<void>;
}

/** Presses, moves to and fro, checks and releases. */
async function drag(flow: FlowPage, steps: number, { from, until, check }: Drag): Promise<Sample> {
  const { mouse } = flow.page;
  const to = (step: number): Promise<void> => mouse.move(from.x + sway(step), from.y + sway(step));
  await mouse.move(from.x, from.y);
  await mouse.down();
  for (let step = 1; step <= WARM_UP; step++) await to(step);
  const sample = await flow.measure('pointermove', steps, until, (index) => to(WARM_UP + 1 + index));
  await check(sway(WARM_UP + steps));
  await mouse.up();
  return sample;
}

/** Drags from a point and expects a node to have moved as far as the pointer. */
async function dragNode(
  flow: FlowPage,
  steps: number,
  { id, from, moves = flow.nodeSelector(id) }: { id: string; from: Drag['from']; moves?: string },
): Promise<Sample> {
  const node = flow.node(id);
  const start = await flow.box(node);
  return drag(flow, steps, {
    from,
    until: { changed: moves, attribute: 'style' },
    check: async (distance) => {
      const { x, y } = await flow.box(node);
      // The first step of 2 pixels only passes the drag threshold, in both libraries.
      expect(Math.abs(x - start.x - distance)).toBeLessThan(3);
      expect(Math.abs(y - start.y - distance)).toBeLessThan(3);
    },
  });
}

const firstRender: Scenario = {
  name: 'first-render',
  title: 'First render',
  graph: 'grid',
  view: 'fit',
  run: (flow) => flow.measure('click', 1, flow.shown('a'), () => flow.press('mount')),
};

const dragOne: Scenario = {
  name: 'drag-one',
  title: 'Drag one node',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const id = middle(flow);
    return dragNode(flow, steps, { id, from: await flow.centre(flow.node(id)) });
  },
};

const dragSelection: Scenario = {
  name: 'drag-selection',
  title: 'Drag a selection of 100',
  graph: 'selection',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    expect(await flow.selectedNodes()).toBe(100);
    // Another node of the selection than the pressed one is looked at: the one to its right.
    const id = `a-${String(middleOf(flow.options.size) + 1)}`;
    return dragNode(flow, steps, { id, from: await flow.centre(flow.node(middle(flow))) });
  },
};

const dragCulled: Scenario = {
  name: 'drag-culled',
  title: 'Drag all nodes, with only the ones in view rendered',
  graph: 'grid',
  view: 'centre',
  culled: true,
  sizes: [1000],
  async run(flow, steps) {
    await flow.mount();
    const id = middle(flow);
    const until: Until = { changed: flow.nodeSelector(id), attribute: 'class' };
    await flow.repeat('click', 1, until, () => flow.press('select'));
    return dragNode(flow, steps, { id, from: await flow.centre(flow.node(id)) });
  },
};

const dragParent: Scenario = {
  name: 'drag-parent',
  title: 'Drag a parent with 1000 children (99 of 100 nodes, 999 of 1000)',
  graph: 'parent',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const { x, y } = await flow.box(flow.node('a-0'));
    // The last child is looked at, and the group is pressed in its padding.
    const id = `a-${String(Math.min(1000, flow.options.size - 1))}`;
    return dragNode(flow, steps, { id, from: { x: x + 3, y: y + 3 } });
  },
};

const pan: Scenario = {
  name: 'pan',
  title: 'Pan',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const from = flow.inPane({ x: 20, y: PANE.height / 2 });
    return dragNode(flow, steps, { id: middle(flow), from, moves: flow.selector('viewport') });
  },
};

const zoom: Scenario = {
  name: 'zoom',
  title: 'Zoom with the wheel',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const { mouse } = flow.page;
    const node = flow.node(middle(flow));
    const { width } = await flow.box(node);
    const at = flow.inPane({ x: PANE.width / 2, y: PANE.height / 2 });
    await mouse.move(at.x, at.y);
    const until: Until = { changed: flow.selector('viewport'), attribute: 'style' };
    const turn = (step: number): Promise<void> => mouse.wheel(0, step % (2 * WARM_UP) < WARM_UP ? -20 : 20);
    await flow.repeat('wheel', WARM_UP, until, turn);
    expect((await flow.box(node)).width).toBeGreaterThan(width * 1.1);
    return flow.measure('wheel', steps, until, (index) => turn(WARM_UP + index));
  },
};

const connect: Scenario = {
  name: 'connect',
  title: 'Start a connection and move the pointer',
  graph: 'grid',
  // At the zoom of the whole graph a handle is smaller than a pixel.
  view: 'centre',
  async run(flow, steps) {
    await flow.mount();
    const from = await flow.centre(flow.node(middle(flow)).locator('.source'));
    const line = flow.page.locator(flow.selector('connectionline'));
    const sample = await drag(flow, steps, {
      from,
      // The pointer never comes near another handle, where the line would stand still.
      until: { changed: `${flow.selector('connectionline')} path`, attribute: 'd' },
      check: () => expect(line).toHaveCount(1),
    });
    await expect(line).toHaveCount(0);
    return sample;
  },
};

const marquee: Scenario = {
  name: 'marquee',
  title: 'Marquee over half the graph',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const { mouse, keyboard } = flow.page;
    // Between the graph and the strip along the edge of the pane where a selection pans.
    const inset = 50;
    const from = flow.inPane({ x: inset, y: inset });
    const to = async (step: number): Promise<void> => {
      const part = step / (WARM_UP + steps);
      await mouse.move(from.x + part * (PANE.width / 2 - inset), from.y + part * (PANE.height - 2 * inset));
    };
    await mouse.move(from.x, from.y);
    await keyboard.down('Shift');
    await mouse.down();
    for (let step = 1; step <= WARM_UP; step++) await to(step);
    const until: Until = { changed: flow.selector('selection'), attribute: 'style' };
    const sample = await flow.measure('pointermove', steps, until, (index) => to(WARM_UP + 1 + index));
    await mouse.up();
    await keyboard.up('Shift');
    const { size } = flow.options;
    await expect.poll(() => flow.selectedNodes()).toBeGreaterThanOrEqual(size * 0.4);
    expect(await flow.selectedNodes()).toBeLessThanOrEqual(size * 0.6);
    return sample;
  },
};

const replaceAll: Scenario = {
  name: 'replace-all',
  title: 'Replace all nodes (another document)',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const until = (index: number): Until => flow.shown(index % 2 === 0 ? 'b' : 'a');
    const replace = (): Promise<void> => flow.press('replace');
    await flow.repeat('click', 2, until, replace);
    return flow.measure('click', Math.min(4, clicksFor(steps)), until, replace);
  },
};

const updateData: Scenario = {
  name: 'update-data',
  title: 'Update the data of one node',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    // Every click is for the next node.
    const until = (step: number): Until => ({ changed: flow.nodeSelector(`a-${String(step)}`) });
    const update = (): Promise<void> => flow.press('update');
    await flow.repeat('click', WARM_UP, until, update);
    const clicks = clicksFor(steps);
    const sample = await flow.measure('click', clicks, (index) => until(WARM_UP + index), update);
    const last = String(WARM_UP + clicks - 1);
    await expect(flow.node(`a-${last}`)).toContainText(`update ${last}`);
    return sample;
  },
};

const selectEverything: Scenario = {
  name: 'select-all',
  title: 'Select all nodes and edges, and none, in turn',
  graph: 'grid',
  view: 'fit',
  async run(flow, steps) {
    await flow.mount();
    const until: Until = {
      changed: flow.nodeSelector(`a-${String(flow.options.size - 1)}`),
      attribute: 'class',
    };
    const select = (): Promise<void> => flow.press('select');
    await flow.repeat('click', 1, until, select);
    expect(await flow.selectedNodes()).toBe(flow.options.size);
    await flow.repeat('click', 1, until, select);
    expect(await flow.selectedNodes()).toBe(0);
    return flow.measure('click', clicksFor(steps), until, select);
  },
};

const animate: Scenario = {
  name: 'animate',
  title: 'Move all nodes at once, for two seconds',
  graph: 'grid',
  view: 'fit',
  async run(flow) {
    await flow.mount();
    const last = `a-${String(flow.options.size - 1)}`;
    const { x } = await flow.box(flow.node(last));
    // There and back: the compiler has seen the code after the first journey.
    await flow.measureFrames('animate', last);
    expect((await flow.box(flow.node(last))).x).toBeGreaterThan(x);
    const sample = await flow.measureFrames('animate', last);
    expect(Math.abs((await flow.box(flow.node(last))).x - x)).toBeLessThan(1);
    return sample;
  },
};

const leak: Scenario = {
  name: 'leak',
  title: 'Mount and destroy 100 flows',
  graph: 'grid',
  view: 'fit',
  sizes: [100],
  async run(flow, steps) {
    const cycles = (count: number): Promise<Sample> =>
      flow.measure(
        'click',
        2 * count,
        (index) => (index % 2 === 0 ? flow.shown('a') : flow.gone()),
        () => flow.press('mount'),
      );
    // The first flows leave compiled code behind, once.
    const before = await cycles(Math.min(20, steps));
    const flows = Math.min(100, steps * 5);
    const sample = await cycles(flows);
    return {
      ...sample,
      left: {
        bytes: (sample.heap - before.heap) / flows,
        domNodes: (sample.domNodes - before.domNodes) / flows,
        listeners: (sample.listeners - before.listeners) / flows,
      },
    };
  },
};

/**
 * What a person waits for with nothing to look at. These are measured once more with the frame rate of a screen,
 * which the others go without: there every frame too many costs up to 17 ms, and here next to nothing.
 */
export const LATENCY: readonly Scenario[] = [firstRender, replaceAll];
export const LATENCY_SIZES = [30, 300, 1000] as const;

export const SCENARIOS: readonly Scenario[] = [
  firstRender,
  dragOne,
  dragSelection,
  dragCulled,
  dragParent,
  pan,
  zoom,
  connect,
  marquee,
  replaceAll,
  updateData,
  selectEverything,
  animate,
  leak,
];
