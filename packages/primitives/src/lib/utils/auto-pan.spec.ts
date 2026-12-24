import { Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Viewport, XYPosition } from '@wireloom/kernel';
import { ManualClock } from '../clock';
import { ViewportState } from '../contracts';
import { fake } from '../testing-internal';
import { AutoPan } from './auto-pan';

/** A viewport that goes no further left than -25. */
function setup() {
  const viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  const panBy = ({ x, y }: XYPosition): XYPosition => {
    const from = viewport();
    const to = { x: Math.max(-25, from.x + x), y: from.y + y };
    if (to.x !== from.x || to.y !== from.y) viewport.set({ ...from, ...to });
    return { x: to.x - from.x, y: to.y - from.y };
  };
  const clock = new ManualClock();
  const flow = { injector: TestBed.inject(Injector), viewport: fake(ViewportState, { viewport, panBy }), clock };
  const moved: number[] = [];
  const autoPan = new AutoPan(flow, ({ x }) => moved.push(x));
  TestBed.tick();
  return { autoPan, clock, viewport, heard: () => moved.splice(0) };
}

describe('AutoPan', () => {
  it('moves the viewport once for each frame, in an effect, and tells what it really moved by', () => {
    const { autoPan, clock, viewport, heard } = setup();
    autoPan.pan({ x: -10, y: 0 });
    clock.tick();
    expect(viewport().x).toBe(0);
    TestBed.tick();
    expect([viewport().x, heard()]).toEqual([-10, [-10]]);
    // Another speed goes on in the same frames.
    autoPan.pan({ x: -8, y: 0 });
    for (let i = 0; i < 3; i++) {
      clock.tick();
      TestBed.tick();
    }
    expect([viewport().x, heard()]).toEqual([-25, [-8, -7, 0]]);
  });

  it('makes up for frames that wait, once', () => {
    const { autoPan, clock, viewport, heard } = setup();
    autoPan.pan({ x: -5, y: 0 });
    clock.tick();
    clock.tick();
    autoPan.catchUp();
    TestBed.tick();
    expect([viewport().x, heard()]).toEqual([-10, [-10]]);
  });

  it('tells when something else moves the viewport, and nothing when nothing does', () => {
    const { autoPan, viewport, heard } = setup();
    autoPan.catchUp();
    expect(heard()).toEqual([]);
    viewport.set({ x: 7, y: 0, zoom: 2 });
    TestBed.tick();
    expect(heard()).toEqual([0]);
  });

  it('stands still without a velocity and after its end', () => {
    const { autoPan, clock, viewport, heard } = setup();
    autoPan.pan({ x: -5, y: 0 });
    autoPan.pan(null);
    clock.tick();
    TestBed.tick();
    autoPan.pan({ x: -5, y: 0 });
    autoPan.stop();
    clock.tick();
    viewport.set({ x: 1, y: 0, zoom: 1 });
    TestBed.tick();
    expect([viewport().x, heard()]).toEqual([1, []]);
  });
});
