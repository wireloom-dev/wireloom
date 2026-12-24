import type { Browser } from '@playwright/test';
import { pages } from '../../apps/reference/src/shared/pages';
import type { Frame, HandleState } from '../../apps/reference/src/shared/probe';
import { mergeSettings, type XY } from '../../apps/reference/src/shared/settings';
import { FlowPage, type Library } from './flow-page';
import { needsTouch, type Input, type Place, type Scenario, type Step } from './scenario';

/**
 * What a page did with a scenario: plain data. `frames[0]` is the state before the first input, and `frames[n + 1]`
 * the one after `inputs[n]` has settled.
 */
export interface Trace {
  readonly scenario: Scenario;
  readonly inputs: readonly Input[];
  readonly frames: readonly Frame[];
  /** Where the handles are at the start, relative to their nodes. */
  readonly handles: readonly HandleState[];
}

/** A transition of the buttons takes 200 milliseconds, and React tells the end of a wheel zoom after up to 300. */
const FRAMES_UNTIL_STILL = 20;
const DEFAULT_MOVES = 4;

/** Runs a scenario on the React Flow page. It decides where every place is. */
export function record(browser: Browser, origin: string, scenario: Scenario): Promise<Trace> {
  return onPage(browser, origin, scenario, 'react-flow', async (flow, start) => {
    const inputs: Input[] = [];
    const frames = [start];
    const send = async (input: Input) => {
      inputs.push(input);
      frames.push(await flow.send(input));
    };
    const handles = await flow.handles();
    for (const step of scenario.steps) await perform(flow, step, send, scenario.lenient);
    return { scenario, inputs, frames, handles };
  });
}

/** Sends the inputs of a recording to a page, ours unless told otherwise. */
export function replay(
  browser: Browser,
  origin: string,
  { scenario, inputs }: Pick<Trace, 'scenario' | 'inputs'>,
  library: Library = 'wireloom',
): Promise<readonly Frame[]> {
  return onPage(browser, origin, scenario, library, async (flow, start) => {
    const frames = [start];
    for (const input of inputs) frames.push(await flow.send(input));
    return frames;
  });
}

async function onPage<Result>(
  browser: Browser,
  origin: string,
  scenario: Scenario,
  library: Library,
  run: (flow: FlowPage, start: Frame) => Promise<Result>,
): Promise<Result> {
  const flow = await FlowPage.open(browser, origin, {
    library,
    page: scenario.page,
    settings: scenario.settings ?? {},
    touch: needsTouch(scenario),
  });
  try {
    // What a library tells while it starts is not caused by input, so it is not compared.
    const start = { ...(await flow.look(10)), events: [], changes: [] };
    const result = await run(flow, start);
    if (flow.errors.length > 0) throw new Error(`The ${library} page reported:\n${flow.errors.join('\n')}`);
    return result;
  } finally {
    await flow.close();
  }
}

type Send = (input: Input) => Promise<void>;

async function perform(flow: FlowPage, step: Step, send: Send, isLenient = false): Promise<void> {
  const find = async (place: Place): Promise<XY | null> => {
    if ('move' in place) throw new Error('A step cannot begin with a movement.');
    const point = await flow.find(place);
    if (!point && !isLenient) throw new Error(`There is no ${JSON.stringify(place)}.`);
    return point && isLenient ? flow.inside(point) : point;
  };
  switch (step.kind) {
    case 'pointer': {
      const { button = 'left', clicks = 1, moves = DEFAULT_MOVES, rest = 0 } = step;
      const [first, ...others] = await lookUp(step.path, find, isLenient ? (point) => flow.inside(point) : undefined);
      if (!first) return;
      await holding(step.holding, send, async () => {
        await send({ type: 'move', ...first });
        for (let click = 1; click < clicks; click++) {
          await send({ type: 'down', ...first, button, clicks: click });
          await send({ type: 'up', ...first, button, clicks: click });
        }
        if (clicks > 0) await send({ type: 'down', ...first, button, clicks });
        let from = first;
        for (const to of others) {
          for (let move = 1; move <= moves; move++) await send({ type: 'move', ...between(from, to, move / moves) });
          from = to;
        }
        if (rest > 0) await send({ type: 'rest', frames: rest });
        if (clicks > 0) await send({ type: 'up', ...from, button, clicks });
      });
      return;
    }
    case 'wheel': {
      const at = await find(step.at);
      if (!at) return;
      await send({ type: 'move', ...at });
      await holding(step.holding, send, async () => {
        for (const [dx, dy] of step.turns) await send({ type: 'wheel', ...at, dx, dy, pinch: step.pinch ?? false });
        await send({ type: 'rest', frames: FRAMES_UNTIL_STILL });
      });
      return;
    }
    case 'pinch': {
      const at = await find(step.at);
      if (!at) return;
      const [dx, dy] = step.by ?? [0, 0];
      for (let move = 0; move <= DEFAULT_MOVES; move++) {
        const share = move / DEFAULT_MOVES;
        const half = (step.from + (step.to - step.from) * share) / 2;
        const middle = { x: at.x + dx * share, y: at.y + dy * share };
        await send({
          type: 'touch',
          points: [-half, half].map((offset) => {
            const point = { x: middle.x + offset, y: middle.y };
            return isLenient ? flow.inside(point) : point;
          }),
        });
      }
      await send({ type: 'touch', points: [] });
      return;
    }
    case 'keys':
      for (const chord of step.press) {
        // "+" itself is a key.
        const keys = chord === '+' ? ['+'] : chord.split('+');
        await holding(keys, send, () => Promise.resolve());
      }
      // The pan to a node that got the focus takes time.
      await send({ type: 'rest', frames: FRAMES_UNTIL_STILL });
      return;
    case 'viewport':
      return send({ type: 'viewport', width: step.width, height: step.height });
    case 'options':
      return send({ type: 'options', settings: step.settings });
    case 'call':
      await send({ type: 'call', call: step.call });
      // With a duration it is a transition.
      return send({ type: 'rest', frames: FRAMES_UNTIL_STILL });
  }
}

async function holding(keys: readonly string[] = [], send: Send, run: () => Promise<void>): Promise<void> {
  for (const key of keys) await send({ type: 'keydown', key });
  await run();
  for (const key of [...keys].reverse()) await send({ type: 'keyup', key });
}

/** The points of a path, up to a place that is not there. */
async function lookUp(
  path: readonly Place[],
  find: (place: Place) => Promise<XY | null>,
  limit: (point: XY) => XY = (point) => point,
): Promise<XY[]> {
  const points: XY[] = [];
  for (const place of path) {
    const from = points.at(-1);
    const point =
      'move' in place && from ? limit({ x: from.x + place.move[0], y: from.y + place.move[1] }) : await find(place);
    if (!point) return points;
    points.push(point);
  }
  return points;
}

const between = (from: XY, to: XY, share: number): XY => ({
  x: Math.round(from.x + (to.x - from.x) * share),
  y: Math.round(from.y + (to.y - from.y) * share),
});

/** The options a scenario starts with, those of its page included. */
export const settingsOf = (scenario: Scenario) => mergeSettings(pages[scenario.page].settings, scenario.settings ?? {});
