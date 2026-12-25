// From WP-422 (packages/renderers/webgl/testing at f1fee56).
// How long callbacks run. In place before Angular starts, which asks for these functions when it needs them.
let spent = 0;
let depth = 0;

/** Milliseconds of script so far. */
export const scriptTime = (): number => spent;

/** Runs something and counts its time. */
export function counted<T>(run: () => T): T {
  if (depth > 0) return run();
  const from = performance.now();
  depth++;
  try {
    return run();
  } finally {
    depth--;
    spent += performance.now() - from;
  }
}

/** The one of the browser, for what is not to be counted. */
export const nextFrame = window.requestAnimationFrame.bind(window);

/** Counts what timers, animation frames and size observers run. */
export function countScript(): void {
  const timeout = window.setTimeout.bind(window);
  const Observer = window.ResizeObserver;
  window.requestAnimationFrame = (callback) =>
    nextFrame((time) => {
      counted(() => {
        callback(time);
      });
    });
  window.setTimeout = ((handler: (...values: unknown[]) => void, delay?: number, ...values: unknown[]) =>
    timeout(() => {
      counted(() => {
        handler(...values);
      });
    }, delay)) as typeof window.setTimeout;
  window.ResizeObserver = class extends Observer {
    constructor(callback: ResizeObserverCallback) {
      super((entries, observer) => {
        counted(() => {
          callback(entries, observer);
        });
      });
    }
  };
}
