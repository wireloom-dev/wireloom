// The measuring part comes from WP-422 (packages/renderers/webgl/testing at f1fee56), with scenarios of its own.
import { PANE } from './graph';
import { counted, nextFrame, scriptTime } from './script-time';

/** One value for each step. */
export interface Result {
  /** From the frame with the result of one step to the frame with the result of the next. */
  step: number[];
  script: number[];
  /** How many frames until the result was there. More than one: something answered later, as a worker does. */
  frames: number[];
  /** Of the draws the graphics card was asked about. Only the prototype says it. */
  gpu: number[];
}

export interface Scenario {
  /** What has to be so before it begins, and is not measured. */
  prepare?(): void;
  begin?(): void;
  change(step: number): void;
  /** Something that is different when the result of a step is in the page. */
  state(): unknown;
  end?(): void;
}

/** What a page can do besides pointer and wheel. */
export interface Editor {
  /** The viewport the page began with. */
  home(): void;
  /** Selects exactly these nodes, or all with their edges. */
  select(nodes: readonly number[] | 'all' | 'none'): void;
  add(): void;
  remove(): void;
  undo?(): void;
  redo?(): void;
  /** Milliseconds of the graphics card since the last question. */
  gpuTimes?(): number[];
  /** Different after each change that the page shows. */
  state(kind: 'viewport' | 'drag' | 'selection' | 'elements'): unknown;
  /** Where on the page the node in the middle is. */
  middle(): { x: number; y: number };
}

const find = (selector: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`There is no ${selector}.`);
  return element;
};

let beat = 0;
/**
 * The next frame. Chromium keeps to 60 frames a second, whatever its flags say, unless something in the page has
 * changed. So a small element beside the flow moves each time, on a layer of its own.
 */
export const frame = (): Promise<number> => {
  find('.beat').style.transform = `translateX(${String(++beat % 2)}px)`;
  return new Promise((done) =>
    nextFrame(() => {
      done(performance.now());
    }),
  );
};

const channel = new MessageChannel();
/** Outside of a frame, where the browser runs the listeners of an input too. */
const task = (): Promise<void> =>
  new Promise((done) => {
    channel.port2.onmessage = () => {
      done();
    };
    channel.port1.postMessage(null);
  });

/** Presses what is at a point of the page, and moves from there. */
function press(at: () => { x: number; y: number }, button: 0 | 1) {
  const pressed = button === 0 ? 1 : 4;
  let place = { x: 0, y: 0 };
  let target: Element | null = null;
  const send = (type: string, dx: number, dy: number, buttons: number): void => {
    const init = { bubbles: true, cancelable: true, composed: true, pointerId: 1, isPrimary: true };
    const changed = type === 'pointermove' ? -1 : button;
    target?.dispatchEvent(
      new PointerEvent(type, {
        ...init,
        pointerType: 'mouse',
        button: changed,
        buttons,
        clientX: place.x + dx,
        clientY: place.y + dy,
      }),
    );
  };
  return {
    begin: () => {
      place = at();
      target = document.elementFromPoint(place.x, place.y);
      send('pointerdown', 0, 0, pressed);
    },
    change: (step: number) => {
      send('pointermove', 60 * Math.sin((step + 1) / 6), 40 * Math.sin((step + 1) / 9), pressed);
    },
    end: () => {
      send('pointerup', 0, 0, 0);
    },
  };
}

export function scenarios(editor: Editor, many: readonly number[]): Record<string, () => Scenario> {
  const centre = { x: PANE.width / 2, y: PANE.height / 2 };
  const drag = (nodes: readonly number[] | 'none' | 'all'): Scenario => ({
    prepare: () => {
      editor.select(nodes);
    },
    ...press(() => editor.middle(), 0),
    state: () => editor.state('drag'),
  });
  return {
    pan: () => ({ ...press(() => centre, 1), state: () => editor.state('viewport') }),
    // A flight over the graph: each step shows another part, which is the hard case for culling.
    fly: () => {
      const moves = press(() => centre, 1);
      return {
        ...moves,
        change: (step) => {
          const pane = find('.angular-flow__pane');
          pane.dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              pointerId: 1,
              isPrimary: true,
              pointerType: 'mouse',
              buttons: 4,
              button: -1,
              clientX: centre.x - 120 * (step + 1),
              clientY: centre.y,
            }),
          );
        },
        state: () => editor.state('viewport'),
      };
    },
    zoom: () => ({
      change: (step) => {
        const init = { bubbles: true, cancelable: true, composed: true, clientX: centre.x, clientY: centre.y };
        find('.angular-flow__pane').dispatchEvent(
          new WheelEvent('wheel', { ...init, deltaY: step % 20 < 10 ? 20 : -20 }),
        );
      },
      state: () => editor.state('viewport'),
    }),
    drag: () => drag('none'),
    'drag-many': () => drag(many),
    'drag-all': () => drag('all'),
    // A move of everything is taken back and done again.
    undo: () => ({
      prepare: () => {
        editor.select('all');
      },
      change: (step) => {
        if (step % 2) editor.redo?.();
        else editor.undo?.();
      },
      state: () => editor.state('elements'),
    }),
    'select-one': () => {
      const [first = 0, second = 1] = many;
      return {
        change: (step) => {
          editor.select([step % 2 ? first : second]);
        },
        state: () => editor.state('selection'),
      };
    },
    'select-all': () => {
      let selected = false;
      return {
        change: () => {
          selected = !selected;
          editor.select(selected ? 'all' : 'none');
        },
        state: () => editor.state('selection'),
      };
    },
    // One node with one edge comes, and goes again.
    'add-delete': () => {
      let added = false;
      return {
        change: () => {
          added = !added;
          if (added) editor.add();
          else editor.remove();
        },
        state: () => editor.state('elements'),
      };
    },
  };
}

/** The steps nobody counts: the code is compiled, and the first moves of a pointer decide which gesture begins. */
const WARM_UP = 4;

/** Begins a scenario. */
export async function warmUp(scenario: Scenario, editor: Editor): Promise<void> {
  editor.home();
  scenario.prepare?.();
  // The gesture of the scenario before is over a moment after its last event.
  await new Promise((done) => setTimeout(done, 500));
  await frame();
  scenario.begin?.();
  for (let step = 0; step < WARM_UP; step++) await take(scenario, step, step === 0 ? 300 : 30_000);
}

/** Does one step and waits until its result is in the page. */
async function take(scenario: Scenario, step: number, limit: number): Promise<{ now: number; frames: number }> {
  await task();
  const before = scenario.state();
  const from = performance.now();
  counted(() => {
    scenario.change(step);
  });
  for (let frames = 1; ; frames++) {
    const now = await frame();
    if (scenario.state() !== before) return { now, frames };
    if (now - from < limit) continue;
    if (step === 0) return { now, frames };
    throw new Error(`Step ${String(step)} changed nothing: ${String(before)}`);
  }
}

/**
 * Does the steps of a scenario, each when the result of the one before is there.
 *
 * @param scenario - what a step is
 * @param steps - as many of them
 * @param editor - the page
 * @param limit - stops after so many milliseconds, but not before three steps
 */
export async function run(scenario: Scenario, steps: number, limit: number, editor: Editor): Promise<Result> {
  const result: Result = { step: [], script: [], frames: [], gpu: [] };
  editor.gpuTimes?.();
  let last = await frame();
  const end = last + limit;
  for (let step = 0; step < steps && (step < 3 || last < end); step++) {
    const script = scriptTime();
    const { now, frames } = await take(scenario, step + WARM_UP, 30_000);
    result.step.push(now - last);
    result.script.push(scriptTime() - script);
    result.frames.push(frames);
    last = now;
  }
  result.gpu = editor.gpuTimes?.() ?? [];
  return result;
}

/** Shows the page, and says how long it takes until nothing changes any more. */
export async function firstDraw(mount: () => void, isShown: () => boolean, size: () => number) {
  await frame();
  await task();
  const script = scriptTime();
  const from = performance.now();
  counted(mount);
  let shown = 0;
  let still = 0;
  let last = -1;
  let changed = 0;
  while (still < 4) {
    const now = await frame();
    if (now - from > 240_000) throw new Error(`not shown after ${String(Math.round(now - from))} ms`);
    if (!isShown()) continue;
    shown ||= now - from;
    const count = size();
    if (count !== last) {
      changed = now - from;
      still = 0;
      last = count;
    } else still++;
  }
  return { shown, done: changed, script: scriptTime() - script, elements: last };
}
