// The stopwatch inside the page. It is the same code for both libraries and starts before either of them.

/** What a step begins with. */
export type StepInput = 'pointermove' | 'wheel' | 'click';

/** What the page has to show for a step to be over. */
export type Until =
  /** An element that is there from the start has another value in an attribute, or another text without one. */
  | { readonly changed: string; readonly attribute?: string }
  /** So many elements match the selector, and the one with `visible` is not hidden, as a node is until it is measured. */
  | { readonly count: number; readonly of: string; readonly visible?: string };

declare global {
  interface Window {
    /** Times the steps that begin with `input` from now on. */
    benchRecord: (input: StepInput, until: Until) => void;
    /** Watches an element that the page moves by itself, and tells the milliseconds between the frames that moved it. */
    benchFrames: (selector: string) => Promise<number[]>;
    /** The runner puts this here. It gets the milliseconds of each step, as text. */
    benchStep: (milliseconds: string) => void;
  }
}

/** Frames without a change after which a movement is over. Some frames of a busy page show nothing new. */
const STILL = 10;

/** Resolves when the movement is over. A frame that shows what the one before showed is part of the next gap. */
function frames(selector: string): Promise<number[]> {
  const style = (): string | null | undefined => document.querySelector(selector)?.getAttribute('style');
  return new Promise((resolve) => {
    const gaps: number[] = [];
    let before = style();
    let last: number | undefined;
    let still = 0;
    const look = (time: number): void => {
      const now = style();
      still += 1;
      if (now !== before) {
        if (last !== undefined) gaps.push(time - last);
        last = time;
        before = now;
        still = 0;
      }
      if (last !== undefined && still === STILL) resolve(gaps);
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

function read({ changed, attribute }: { changed: string; attribute?: string }): string | null | undefined {
  const element = document.querySelector(changed);
  return attribute === undefined ? element?.textContent : element?.getAttribute(attribute);
}

/**
 * Installs `window.benchRecord` and `window.benchFrames`.
 *
 * A step is timed from the first listener that sees the input event until the main thread has painted the frame
 * that shows what came of it: handlers, change detection or render, style, layout and paint, in as many frames as
 * the library takes. React Flow draws a drag one frame after the pointer event, so the end of the first frame says
 * nothing. What the compositor and the raster threads do afterwards is not in it.
 */
export function installRecorder(): void {
  let input: StepInput | undefined;
  let until: Until | undefined;
  let before: string | null | undefined;
  let from: number | undefined;

  const isShown = (): boolean => {
    if (!until) return true;
    if ('changed' in until) return read(until) !== before;
    if (document.querySelectorAll(until.of).length !== until.count) return false;
    if (until.visible === undefined) return true;
    const element = document.querySelector(until.visible);
    return element !== null && getComputedStyle(element).visibility === 'visible';
  };

  // A message sent while a frame is made arrives after the browser has painted it.
  const painted = new MessageChannel();
  painted.port2.onmessage = () => {
    if (from === undefined) return;
    const milliseconds = performance.now() - from;
    from = undefined;
    window.benchStep(String(milliseconds));
  };

  // A new observation is answered in the same frame, after every animation frame callback and before the paint. A
  // look after the paint could see a change that is not painted yet.
  const beforePaint = new ResizeObserver(() => {
    beforePaint.disconnect();
    if (from === undefined) return;
    if (isShown()) painted.port1.postMessage(null);
    else nextFrame();
  });
  const nextFrame = (): void => {
    requestAnimationFrame(() => {
      beforePaint.observe(document.documentElement);
    });
  };

  for (const type of ['pointermove', 'wheel', 'click'] as const) {
    window.addEventListener(
      type,
      () => {
        if (type !== input || from !== undefined) return;
        if (until && 'changed' in until) before = read(until);
        from = performance.now();
        nextFrame();
      },
      { capture: true, passive: true },
    );
  }

  window.benchFrames = frames;
  window.benchRecord = (nextInput, nextUntil) => {
    input = nextInput;
    until = nextUntil;
    from = undefined;
  };
}
