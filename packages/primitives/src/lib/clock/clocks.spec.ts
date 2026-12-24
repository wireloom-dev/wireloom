import { Component, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { createViewportTransition, type Viewport } from '@wireloom/kernel';
import { provideFlowBehavior, provideWireloom, withClock } from '../config';
import { FlowClock } from '../contracts';
import { WlFlow } from '../flow';
import { FakeClock, createFlowInjector, describeFlowClock, render } from '../testing-internal';
import { BrowserClock, ManualClock, ServerClock } from './index';

describeFlowClock('ManualClock', () => {
  const clock = new ManualClock();
  return {
    clock,
    advance: (milliseconds) => {
      clock.advance(milliseconds);
    },
  };
});

describe('the clock of a flow', () => {
  it('is the one of the platform', () => {
    expect(createFlowInjector().get(FlowClock)).toBeInstanceOf(BrowserClock);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    expect(createFlowInjector().get(FlowClock)).toBeInstanceOf(ServerClock);
  });

  it('is the one of withClock() when there is one', () => {
    const clock = new FakeClock();
    TestBed.configureTestingModule({ providers: [provideWireloom(withClock(clock))] });
    expect(createFlowInjector().get(FlowClock)).toBe(clock);
  });

  it('is the nearest one of withClock()', async () => {
    const outer = new ManualClock();
    const inner = new ManualClock();
    const found: FlowClock[] = [];

    @Component({
      selector: 'app-inner',
      imports: [WlFlow],
      providers: [provideWireloom(withClock(inner))],
      template: '<div wlFlow></div>',
    })
    class Inner {}

    @Component({ imports: [WlFlow, Inner], template: '<div wlFlow></div><app-inner />' })
    class Page {}

    await render(Page, [
      provideWireloom(withClock(outer)),
      provideFlowBehavior(() => {
        found.push(inject(FlowClock));
      }),
    ]);
    expect(found).toEqual([outer, inner]);
    expect(found[1]).toBe(inner);
  });

  it('stands still on the server', () => {
    const clock: FlowClock = new ServerClock();
    const never = () => {
      throw new Error('called');
    };
    clock.frame(never)();
    clock.timeout(never, 0)();
    expect(clock.now()).toBe(0);
  });
});

describe('ManualClock', () => {
  let clock: ManualClock;
  beforeEach(() => {
    clock = new ManualClock();
  });

  /** Asks for a frame in every frame and returns the times. */
  function everyFrame(): number[] {
    const times: number[] = [];
    const next = (time: number) => {
      times.push(time);
      clock.frame(next);
    };
    clock.frame(next);
    return times;
  }

  it('ends a transition of 300 ms after 300 ms, without a timer of the platform', () => {
    const timers = [vi.spyOn(globalThis, 'setTimeout'), vi.spyOn(globalThis, 'requestAnimationFrame')];
    const to: Viewport = { x: 100, y: 50, zoom: 2 };
    const transition = createViewportTransition({ x: 0, y: 0, zoom: 1 }, to, {
      size: { width: 800, height: 600 },
      duration: 300,
    });
    const shown: Viewport[] = [];
    const start = clock.now();
    const step = (time: number) => {
      shown.push(transition.at(time - start));
      if (time - start < transition.duration) clock.frame(step, 'transition');
    };
    clock.frame(step, 'transition');

    clock.advance(299);
    expect(shown.at(-1)).not.toEqual(to);
    expect(clock.scheduled).toBe(1);
    clock.advance(1);
    expect(shown.at(-1)).toEqual(to);
    expect(clock.scheduled).toBe(0);
    for (const timer of timers) {
      expect(timer).not.toHaveBeenCalled();
      timer.mockRestore();
    }
  });

  it('runs a frame every 16 ms and one at the end', () => {
    const times = everyFrame();
    clock.advance(40);
    expect(times).toEqual([16, 32, 40]);
    clock.advance(8);
    expect(times).toEqual([16, 32, 40, 48]);
  });

  it('runs one frame per tick, and the timers before it', () => {
    clock.advance(5);
    const times = everyFrame();
    clock.timeout((time) => times.push(time), 10);
    clock.timeout((time) => times.push(time), 17);
    clock.tick();
    expect(times).toEqual([15, 21]);
    expect(clock.now()).toBe(21);
  });

  it('runs timers and frames in the order they are due', () => {
    const calls: string[] = [];
    const call = (name: string) => (time: number) => calls.push(`${name} ${time.toString()}`);
    clock.timeout(call('late'), 30);
    clock.timeout(call('early'), 10);
    clock.timeout(call('with the frame'), 16);
    clock.frame(call('frame'));
    clock.advance(30);
    expect(calls).toEqual(['early 10', 'with the frame 16', 'frame 16', 'late 30']);
  });

  it('runs a frame a timer asks for', () => {
    const times: number[] = [];
    clock.timeout(() => clock.frame((time) => times.push(time)), 50);
    clock.timeout(() => clock.frame((time) => times.push(time)), 100);
    clock.advance(100);
    expect(times).toEqual([64, 100]);
  });

  it('runs what is due now when no time passes, but no frame', () => {
    const calls: string[] = [];
    clock.timeout(() => calls.push('timer'), -1);
    clock.frame(() => calls.push('frame'));
    clock.advance(0);
    expect(calls).toEqual(['timer']);
  });

  it('is asked for one frame, however many callbacks wait, and for none when idle', () => {
    expect(clock.scheduled).toBe(0);
    const cancel = [clock.frame(() => undefined, 'a'), clock.frame(() => undefined, 'b')];
    expect(clock.scheduled).toBe(1);
    for (const end of cancel) end();
    expect(clock.scheduled).toBe(0);
  });

  it('lets a callback take back another one of the same frame', () => {
    const calls: string[] = [];
    clock.frame(() => {
      calls.push('first');
      second();
    });
    const second = clock.frame(() => calls.push('second'));
    clock.tick();
    expect(calls).toEqual(['first']);
  });

  it('does not take back a later request with the same key', () => {
    const calls: string[] = [];
    const first = clock.frame(() => calls.push('first'), 'key');
    clock.tick();
    clock.frame(() => calls.push('second'), 'key');
    first();
    clock.tick();
    expect(calls).toEqual(['first', 'second']);
  });

  it('runs every callback of a frame when one throws', () => {
    const calls: string[] = [];
    const fail = (message: string) => () => {
      throw new Error(message);
    };
    clock.frame(fail('one'));
    clock.frame(() => calls.push('ran'));
    expect(() => {
      clock.tick();
    }).toThrow('one');
    clock.frame(fail('one'));
    clock.frame(fail('two'));
    clock.frame(() => calls.push('ran'));
    expect(() => {
      clock.tick();
    }).toThrow(AggregateError);
    expect(calls).toEqual(['ran', 'ran']);
  });

  it('runs callbacks outside a reactive context', () => {
    const value = signal(0);
    const write = () => {
      value.update((count) => count + 1);
    };
    const advanced = computed(() => {
      clock.frame(write);
      clock.timeout(write, 1);
      clock.advance(16);
      return true;
    });
    expect(advanced()).toBe(true);
    expect(value()).toBe(2);
  });
});

describe('BrowserClock', () => {
  let frames: FrameRequestCallback[];
  let cancelled: number[];
  beforeEach(() => {
    frames = [];
    cancelled = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => cancelled.push(handle));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('asks the browser for one frame, however many callbacks wait', () => {
    const clock = new BrowserClock();
    const times: number[] = [];
    for (const key of ['auto-pan', 'transition', 'measure']) clock.frame((time) => times.push(time), key);
    expect(frames).toHaveLength(1);
    const later = performance.now() + 1000;
    frames[0]?.(later);
    expect(times).toEqual([later, later, later]);
    expect(frames).toHaveLength(1);
    clock.frame(() => undefined);
    expect(frames).toHaveLength(2);
  });

  it('gives the frame back when nobody wants it any more', () => {
    const clock = new BrowserClock();
    const cancel = [clock.frame(() => undefined), clock.frame(() => undefined)];
    cancel[0]?.();
    expect(cancelled).toEqual([]);
    cancel[1]?.();
    cancel[1]?.();
    expect(cancelled).toEqual([1]);
    clock.frame(() => undefined);
    expect(frames).toHaveLength(2);
  });

  it('never goes back when a frame started before the last look at the time', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(105);
    const clock = new BrowserClock();
    const times = [clock.now()];
    clock.frame((time) => times.push(time));
    frames[0]?.(100);
    now.mockReturnValue(103);
    times.push(clock.now());
    expect(times).toEqual([105, 105, 105]);
  });

  it('runs a timeout with the time and takes it back', async () => {
    const clock = new BrowserClock();
    const calls: string[] = [];
    clock.timeout(() => calls.push('never'), 0)();
    const before = clock.now();
    const time = await new Promise<number>((resolve) => {
      clock.timeout(resolve, 1);
    });
    expect(time).toBeGreaterThanOrEqual(before);
    expect(calls).toEqual([]);
  });
});
