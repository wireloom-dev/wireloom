import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import type { Clock } from '../engine/clock';
import { createPanZoom, defaultOptions, type PanZoomOptions } from '../engine/panzoom';
import { constrainViewport, scrollDelta, viewportTween, wheelDelta, type Viewport } from '../math/viewport';

function manualClock() {
  let now = 0;
  let queue: { at: number; run: () => void }[] = [];
  const add = (callback: () => void, ms: number) => {
    const entry = { at: now + ms, run: callback };
    queue.push(entry);
    return () => void (queue = queue.filter((e) => e !== entry));
  };
  const clock: Clock = { now: () => now, frame: (callback) => add(callback, 16), timeout: add };
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      queue.sort((a, b) => a.at - b.at);
      const next = queue[0];
      if (!next || next.at > end) break;
      queue.shift();
      now = next.at;
      next.run();
    }
    now = end;
  };
  return { clock, advance };
}

function setup(options: Partial<PanZoomOptions> = {}) {
  const { clock, advance } = manualClock();
  const viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  const events: string[] = [];
  const panZoom = createPanZoom({
    viewport,
    size: () => [800, 600],
    options: () => ({ ...defaultOptions, ...options }),
    clock,
    gestureStart: (kind) => events.push(`${kind} start`),
    gestureEnd: (kind) => events.push(`${kind} end`),
  });
  const wheel = (deltaY: number, deltaX = 0) =>
    panZoom.wheel({ point: [400, 300], deltaX, deltaY, deltaMode: 0, ctrlKey: false, shiftKey: false });
  return { panZoom, viewport, events, advance, wheel };
}

const target = { x: 100, y: 50, zoom: 1.5 };

describe('transitions', () => {
  it('resolves true and ends exactly on the target', async () => {
    const { panZoom, viewport, advance } = setup();
    const done = panZoom.setViewport(target, { duration: 100 });
    advance(200);
    await expect(done).resolves.toBe(true);
    expect(viewport()).toBe(target);
  });

  it.each([
    ['a wheel', (s: ReturnType<typeof setup>) => s.wheel(-100)],
    ['a drag', (s: ReturnType<typeof setup>) => s.panZoom.mouseDown({ point: [1, 1], button: 0, ctrlKey: false })],
    ['a touch', (s: ReturnType<typeof setup>) => s.panZoom.touchStart([{ id: 1, point: [1, 1] }], 1)],
    ['another viewport change', (s: ReturnType<typeof setup>) => void s.panZoom.setViewport(target)],
    ['auto-pan', (s: ReturnType<typeof setup>) => s.panZoom.panBy(1, 1)],
  ])('resolves false when %s interrupts it', async (_name, interrupt) => {
    const all = setup();
    const done = all.panZoom.setViewport(target, { duration: 100 });
    all.advance(32);
    interrupt(all);
    await expect(done).resolves.toBe(false);
  });

  it('runs until a newer transition starts, then resolves false', async () => {
    const { panZoom, advance, viewport } = setup();
    const first = panZoom.setViewport(target, { duration: 100 });
    advance(32);
    const second = panZoom.zoomTo(0.5, { duration: 100 });
    advance(200);
    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(true);
    expect(viewport().zoom).toBe(0.5);
  });
});

describe('gestures', () => {
  it('ends a wheel gesture 150 ms after the last wheel', () => {
    const { wheel, events, advance } = setup();
    wheel(-10);
    advance(149);
    wheel(-10);
    advance(149);
    expect(events).toEqual(['wheel start']);
    advance(1);
    expect(events).toEqual(['wheel start', 'wheel end']);
  });

  it('ends a pan-on-scroll gesture 150 ms after the last wheel', () => {
    const { wheel, events, advance } = setup({ panOnScroll: true });
    wheel(10);
    advance(100);
    wheel(10);
    advance(150);
    expect(events).toEqual(['wheel start', 'wheel end']);
  });

  it('starts no wheel gesture at a zoom limit', () => {
    const { wheel, events, viewport } = setup();
    viewport.set({ x: 0, y: 0, zoom: 2 });
    expect(wheel(-100)).toBe('prevent');
    expect(events).toEqual([]);
  });

  it('keeps the grabbed point when something else moves the viewport during a drag', () => {
    const { panZoom, viewport } = setup({ paneDragThreshold: 0 });
    panZoom.mouseDown({ point: [100, 100], button: 0, ctrlKey: false });
    viewport.set({ x: 500, y: 0, zoom: 2 });
    panZoom.mouseMove([110, 100]);
    // The flow point under the old pointer position (100, 100) follows the pointer.
    expect(viewport()).toEqual({ x: 510, y: 0, zoom: 2 });
  });
});

describe('math', () => {
  it('normalises lines and pages, and multiplies a pinch on macOS', () => {
    expect(wheelDelta({ deltaY: 100, deltaMode: 0, ctrlKey: false }, false)).toBeCloseTo(-0.2, 12);
    expect(wheelDelta({ deltaY: 3, deltaMode: 1, ctrlKey: false }, false)).toBeCloseTo(-0.15, 12);
    expect(wheelDelta({ deltaY: 1, deltaMode: 2, ctrlKey: false }, false)).toBe(-1);
    expect(wheelDelta({ deltaY: 2, deltaMode: 0, ctrlKey: true }, true)).toBeCloseTo(-0.04, 12);
    expect(wheelDelta({ deltaY: 2, deltaMode: 0, ctrlKey: true }, false)).toBeCloseTo(-0.004, 12);
  });

  it.each([
    ['free', false, false, [3, 5]],
    ['vertical', false, false, [0, 5]],
    ['horizontal', false, false, [3, 0]],
    ['free', true, false, [5, 0]],
    ['horizontal', true, false, [5, 0]],
    ['vertical', true, false, [0, 5]],
    ['free', true, true, [3, 5]],
  ] as const)('scrolls in %s mode, shift %s, mac %s', (mode, shiftKey, mac, expected) => {
    const sample = { deltaX: 3, deltaY: 5, deltaMode: 0, ctrlKey: false, shiftKey };
    expect(scrollDelta(sample, mode, mac)).toEqual(expected);
  });

  it('centres a pane that is larger than the translate extent', () => {
    const extent = [[0, 0], [100, 100]] as const;
    expect(constrainViewport({ x: 7, y: -7, zoom: 1 }, [300, 200], extent)).toEqual({ x: 100, y: 50, zoom: 1 });
  });

  it.each(['smooth', 'linear'] as const)('starts and ends a %s tween on its viewports', (interpolation) => {
    const from = { x: 3, y: 4, zoom: 0.7 };
    const at = viewportTween(from, target, [800, 600], interpolation);
    expect(at(0).x).toBeCloseTo(from.x, 8);
    expect(at(0).zoom).toBeCloseTo(from.zoom, 10);
    expect(at(1)).toBe(target);
  });
});
