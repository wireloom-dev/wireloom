import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlFlow } from '@wireloom/primitives';
import { Arrays, Canvas, row } from '../api/flow-page.test-d';
import { FakeClock } from '../testing-internal';
import type { FlowGesture, PointerSample } from '../types';
import { GestureArbiter } from './arbiter';
import { DefaultInteractionState } from './default-interaction-state';

@Component({
  imports: [Arrays, Canvas, WlFlow],
  template: '<div wlFlow appArrays [nodes]="nodes"><app-canvas /></div>',
})
class Page {
  readonly nodes = row().nodes;
}

it('tells the diagnostics which gesture asked for a press, which one got it and why', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const flow = FlowHarness.find(TestBed.createComponent(Page));
  await flow.settle();
  const log = vi.spyOn(flow.runtime.diagnostics, 'log').mockImplementation(() => undefined);
  await flow.node('a').drag({ x: 10, y: 0 });
  const lines = log.mock.calls.filter(([topic]) => topic === 'gesture').map(([, gesture, what]) => [gesture, what]);
  expect(lines).toContainEqual(['node-drag', 'may ask: a-node-is-dragged']);
  expect(lines).toContainEqual(['marquee', expect.stringMatching(/^may not ask: /)]);
  expect(lines.filter(([gesture, what]) => gesture === 'node-drag' && !String(what).startsWith('may'))).toEqual([
    ['node-drag', 'claims'],
    ['node-drag', 'starts'],
    ['node-drag', 'ends'],
  ]);
});

it('says nothing in a production build', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const flow = FlowHarness.find(TestBed.createComponent(Page));
  await flow.settle();
  const log = vi.spyOn(flow.runtime.diagnostics, 'log').mockImplementation(() => undefined);
  const { element } = flow.node('a');
  const at = (type: string, x: number): PointerEvent =>
    new PointerEvent(type, { bubbles: true, composed: true, pointerId: 1, isPrimary: true, clientX: x, clientY: 0 });
  vi.stubGlobal('ngDevMode', false);
  try {
    element.dispatchEvent(at('pointerdown', 0));
    expect(flow.runtime.interaction.pointerDown()).toBe(true);
    element.dispatchEvent(at('pointermove', 20));
    element.dispatchEvent(at('pointerup', 20));
  } finally {
    vi.unstubAllGlobals();
  }
  expect(log.mock.calls.filter(([topic]) => topic === 'gesture')).toEqual([]);
});

describe('the trace of three gestures that want the same fingers', () => {
  const session = { move: () => undefined, end: () => undefined, cancel: () => undefined };
  const at = (pointerId: number, type: PointerSample['type']): PointerSample =>
    ({ kind: 'pointer', type, pointerId, pointerType: 'touch', client: { x: 0, y: 0 } }) as PointerSample;
  /** The first finger pans, the second one makes it a pinch, and the third one gets nothing. */
  const gestures: readonly FlowGesture[] = [
    {
      name: 'pinch',
      priority: 2,
      recognize: ({ pointerId }) => (pointerId === 2 ? { adopt: [1], start: () => session } : null),
    },
    {
      name: 'pan',
      priority: 1,
      yieldsTo: ['pinch'],
      recognize: ({ pointerId }) => (pointerId === 2 ? null : { start: () => session }),
    },
  ];

  function play(): string[] {
    const lines: string[] = [];
    const arbiter = new GestureArbiter(new FakeClock(), new DefaultInteractionState(), {
      gestures: () => gestures,
      admits: () => true,
      captured: () => undefined,
      released: () => undefined,
    });
    arbiter.trace = (what, gesture, pointerId) => lines.push(`${gesture} ${what} (${String(pointerId)})`);
    for (const id of [1, 2, 3]) arbiter.down(at(id, 'down'));
    for (const id of [3, 2, 1]) arbiter.up(at(id, 'up'));
    expect(arbiter.busy).toBe(false);
    return lines;
  }

  it('names who gave way, who had to wait and the finger that ended it', () => {
    expect(play()).toEqual([
      'pan claims (1)',
      'pan starts (1)',
      'pinch claims (2)',
      'pinch starts (2)',
      'pan gives way (2)',
      'pan ends (2)',
      'pan claims (3)',
      'pan has to wait for the gesture that runs (3)',
      'pinch ends (1)',
    ]);
  });

  it('is left out of a production build', () => {
    vi.stubGlobal('ngDevMode', false);
    try {
      expect(play()).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
