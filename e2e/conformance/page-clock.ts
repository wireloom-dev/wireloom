/** What `installClock` leaves on the window for the runner. */
export interface PageClock {
  /**
   * Lets time pass, one frame of 16 milliseconds after the other. Between two of them the browser paints, so sizes
   * are measured and React does what it has put off.
   */
  run(frames: number): Promise<void>;
}

declare global {
  interface Window {
    pageClock?: PageClock;
  }
}

/**
 * Replaces the time of a page by one that stands still until the runner moves it. Runs in the page before anything
 * else, so both libraries get it, and must not refer to anything outside of itself.
 *
 * With it an auto-pan or a transition makes the same number of steps on both pages and in every run. The clock of
 * Playwright does the same with four calls into the page for each input, where this one needs one.
 */
export function installClock(): void {
  const FRAME = 16;
  let now = 0;
  let lastId = 0;
  const timers = new Map<number, { at: number; every: number | null; run: () => void }>();
  let frames = new Map<number, (time: number) => void>();
  const paint = window.requestAnimationFrame.bind(window);

  const addTimer = (handler: TimerHandler, delay: number, every: number | null, args: unknown[]): number => {
    if (typeof handler !== 'function') throw new Error('The clock of this page runs functions only.');
    const id = ++lastId;
    timers.set(id, {
      at: now + Math.max(delay, 1),
      every,
      run: () => {
        (handler as (...args: unknown[]) => void)(...args);
      },
    });
    return id;
  };
  /** After every promise that is due: a message comes when none is left. */
  const settled = (): Promise<void> =>
    new Promise((done) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        done();
      };
      port2.postMessage(null);
    });
  const removeTimer = (id: number | undefined): void => {
    if (id !== undefined) timers.delete(id);
  };
  /** What waits for a promise goes before the next timer, as in a browser. */
  const runTimersUntil = async (end: number): Promise<void> => {
    for (;;) {
      const due = [...timers]
        .filter(([, { at }]) => at <= end)
        .sort(([a, left], [b, right]) => left.at - right.at || a - b);
      const [next] = due;
      if (!next) break;
      const [id, timer] = next;
      now = Math.max(now, timer.at);
      if (timer.every === null) timers.delete(id);
      else timer.at = now + Math.max(timer.every, 1);
      timer.run();
      await settled();
    }
    now = end;
  };

  Object.assign(window, {
    setTimeout: (handler: TimerHandler, delay = 0, ...args: unknown[]) => addTimer(handler, delay, null, args),
    setInterval: (handler: TimerHandler, delay = 0, ...args: unknown[]) => addTimer(handler, delay, delay, args),
    clearTimeout: removeTimer,
    clearInterval: removeTimer,
    requestAnimationFrame: (callback: (time: number) => void) => {
      frames.set(++lastId, callback);
      return lastId;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  performance.now = () => now;
  Date.now = () => now;

  /** After the next paint, and after the messages React schedules its work with. */
  const painted = (): Promise<void> =>
    new Promise((done) => {
      paint(() => {
        void settled().then(done);
      });
    });

  window.pageClock = {
    run: async (count) => {
      for (let frame = 0; frame < count; frame++) {
        await painted();
        // The frame in the middle, so that what it asks for "as soon as possible" is done in this round too.
        await runTimersUntil(now + FRAME / 2);
        const due = frames;
        frames = new Map();
        for (const callback of due.values()) callback(now);
        await settled();
        await runTimersUntil(now + FRAME / 2);
      }
      await painted();
    },
  };
}
