/** Gesture traces, replayed by the prototype and by upstream `XYPanZoom`. Pane: 800 x 600. */
import type { PanZoomOptions } from '../engine/panzoom';
import type { Interpolation, Viewport } from '../math/viewport';

/** `[id, x, y]` */
export type Finger = readonly [number, number, number];
export type Step =
  | { wheel: readonly [x: number, y: number, dx: number, dy: number]; mode?: number; ctrl?: true; shift?: true }
  | { down: readonly [number, number]; button?: number }
  | { move: readonly [number, number] }
  | { up: readonly [number, number] }
  | { touch: 'start' | 'move' | 'end'; all: Finger[]; changed: Finger[] }
  | { dbl: readonly [number, number]; shift?: true }
  | { wait: number }
  | { set: Viewport; duration?: number; interpolate?: Interpolation }
  | { zoomTo: number; duration?: number; interpolate?: Interpolation }
  | { zoomBy: number; duration?: number; interpolate?: Interpolation };

export interface Trace {
  readonly name: string;
  readonly options?: Partial<PanZoomOptions>;
  readonly initial?: Viewport;
  readonly steps: Step[];
}

const range = <T>(n: number, step: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => step(i));
const wheel = (x: number, y: number, dy: number, more: object = {}, dx = 0): Step => ({ wheel: [x, y, dx, dy], ...more });
const dragPath = (from: readonly [number, number], by: readonly [number, number], n: number): Step[] => [
  { down: from },
  ...range(n, (i): Step => ({ move: [from[0] + (by[0] * (i + 1)) / n, from[1] + (by[1] * (i + 1)) / n] })),
  { up: [from[0] + by[0], from[1] + by[1]] },
];
const extent: PanZoomOptions['translateExtent'] = [
  [-500, -400],
  [1500, 1000],
];
const touch = (kind: 'start' | 'move' | 'end', all: Finger[], changed: Finger[] = all): Step => ({
  touch: kind,
  all,
  changed,
});

/** A seeded mix of every input, so the traces are not only the cases somebody thought of. */
function random(seed: number, count: number): Step[] {
  let state = seed;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const int = (min: number, max: number) => Math.round(min + next() * (max - min));
  const point = (): [number, number] => [int(0, 800), int(0, 600)];
  return range(count, (): Step[] => {
    const pick = int(0, 7);
    if (pick === 0) return [wheel(...point(), int(-400, 400)), { wait: int(1, 12) * 16 }];
    if (pick === 1) return range(int(2, 5), () => wheel(400, 300, int(-80, 80)));
    if (pick === 2) return dragPath(point(), [int(-300, 300), int(-300, 300)], int(1, 5));
    if (pick === 3) return [{ zoomTo: 0.5 + next() * 1.5 }, wheel(...point(), int(-6, 6), { ctrl: true })];
    if (pick === 4) return [{ set: { x: int(-600, 600), y: int(-600, 600), zoom: 0.5 + next() * 1.5 }, duration: 160 }, { wait: int(1, 14) * 16 }];
    if (pick === 5) return [{ zoomBy: 0.5 + next() * 1.5, duration: 128, interpolate: 'linear' }, { wait: int(1, 10) * 16 }];
    if (pick === 6) return [{ dbl: point() }, { wait: int(1, 20) * 16 }];
    return [{ wait: int(1, 10) * 16 }];
  }).flat();
}

export const traces: Trace[] = [
  {
    name: 'wheel zoom, moving pointer, zoom limits',
    steps: [
      ...range(8, () => wheel(200, 150, -100)),
      ...range(5, (i) => wheel(200 + i * 40, 150 + i * 30, 37)),
      { wait: 200 },
      ...range(20, () => wheel(700, 500, 120)),
      wheel(700, 500, 100),
      { wait: 200 },
      wheel(100, 100, -3, { mode: 1 }),
      wheel(100, 100, -1, { mode: 2 }),
    ],
  },
  {
    name: 'wheel zoom against a translate extent',
    options: { translateExtent: extent, minZoom: 0.2 },
    steps: [
      ...range(6, () => wheel(10, 10, 250)),
      { wait: 200 },
      ...range(4, () => wheel(790, 590, -250)),
      ...range(6, () => wheel(790, 20, 300)),
    ],
  },
  {
    name: 'pinch as wheel with control',
    steps: range(40, (i) => wheel(320, 260, i < 20 ? -2.5 : 3.1, { ctrl: true })),
  },
  {
    name: 'pan on scroll: free, shift, pinch',
    options: { panOnScroll: true, translateExtent: extent },
    steps: [
      ...range(6, () => wheel(400, 300, 90, {}, 60)),
      { wait: 200 },
      wheel(400, 300, -120, { shift: true }),
      wheel(400, 300, 3, { mode: 1 }, -2),
      wheel(400, 300, -20, { ctrl: true }),
      ...range(30, () => wheel(400, 300, -200, {}, -200)),
    ],
  },
  {
    name: 'pan on scroll: vertical',
    options: { panOnScroll: true, panOnScrollMode: 'vertical', panOnScrollSpeed: 1.3 },
    steps: [wheel(1, 1, 90, {}, 60), wheel(1, 1, 50, { shift: true }, 10)],
  },
  {
    name: 'pan on scroll: horizontal',
    options: { panOnScroll: true, panOnScrollMode: 'horizontal' },
    steps: [wheel(1, 1, 90, {}, 60), wheel(1, 1, 50, { shift: true }, 10)],
  },
  {
    name: 'mouse drag',
    steps: [...dragPath([100, 100], [333, 211], 25), ...dragPath([700, 500], [-1000, -900], 10)],
  },
  {
    name: 'mouse drag with threshold 5 and wheel during the drag',
    options: { paneDragThreshold: 5 },
    steps: [
      { down: [100, 100] },
      { move: [102, 103] },
      { move: [103, 104] },
      { up: [103, 104] },
      { down: [100, 100] },
      { move: [101, 101] },
      wheel(300, 300, -200),
      { move: [103, 103] },
      { move: [150, 180] },
      wheel(300, 300, 120),
      { move: [160, 190] },
      { zoomTo: 1.7 },
      { move: [200, 260] },
      { up: [200, 260] },
    ],
  },
  {
    name: 'wheel at the cursor during a drag, and after it',
    steps: [
      { down: [200, 200] },
      { move: [260, 240] },
      wheel(260, 240, -150),
      { move: [300, 280] },
      wheel(300, 280, -150),
      { up: [300, 280] },
      wheel(300, 280, 90),
      wheel(320, 280, 90),
      { down: [320, 280] },
      wheel(320, 280, -90),
      { move: [380, 300] },
      { up: [380, 300] },
      { wait: 200 },
      wheel(380, 300, -90),
    ],
  },
  {
    name: 'mouse drag against a translate extent, also smaller than the pane',
    options: { translateExtent: [[0, 0], [600, 1200]] },
    steps: [...dragPath([400, 300], [500, 500], 12), ...dragPath([400, 300], [-700, -900], 12)],
  },
  {
    name: 'touch drag, pinch, lifted and replaced finger',
    options: { translateExtent: extent },
    steps: [
      touch('start', [[1, 200, 200]]),
      touch('move', [[1, 250, 230]]),
      touch('start', [[1, 250, 230], [2, 400, 300]], [[2, 400, 300]]),
      ...range(10, (i) => touch('move', [[1, 250 - i * 8, 230 - i * 6], [2, 400 + i * 9, 300 + i * 7]])),
      touch('end', [[2, 481, 363]], [[1, 178, 176]]),
      touch('move', [[2, 420, 380]]),
      touch('start', [[2, 420, 380], [3, 600, 500]], [[3, 600, 500]]),
      ...range(8, (i) => touch('move', [[2, 420 + i * 10, 380 + i * 5], [3, 600 - i * 15, 500 - i * 12]])),
      touch('end', [], [[2, 490, 415], [3, 495, 416]]),
    ],
  },
  {
    name: 'double tap',
    steps: [
      { wait: 600 },
      touch('start', [[1, 300, 200]]),
      touch('end', [], [[1, 300, 200]]),
      { wait: 96 },
      touch('start', [[2, 302, 201]]),
      touch('end', [], [[2, 302, 201]]),
      { wait: 320 },
    ],
  },
  {
    name: 'double click, with and without shift',
    options: { translateExtent: extent },
    steps: [{ dbl: [200, 150] }, { wait: 320 }, { dbl: [600, 450], shift: true }, { wait: 96 }, { dbl: [50, 50] }, { wait: 320 }],
  },
  {
    name: 'smooth transitions',
    steps: [
      { set: { x: -900, y: -700, zoom: 1.8 }, duration: 480 },
      { wait: 512 },
      { set: { x: -900, y: -700, zoom: 0.5 }, duration: 320 },
      { wait: 352 },
      { zoomTo: 2, duration: 320 },
      { wait: 352 },
      { zoomBy: 0.4, duration: 320 },
      { wait: 352 },
    ],
  },
  {
    name: 'linear transitions',
    steps: [
      { set: { x: 500, y: 300, zoom: 1.9 }, duration: 480, interpolate: 'linear' },
      { wait: 512 },
      { zoomTo: 0.6, duration: 320, interpolate: 'linear' },
      { wait: 352 },
    ],
  },
  {
    name: 'transitions interrupted, superseded and cancelled',
    steps: [
      { set: { x: -400, y: 200, zoom: 1.5 }, duration: 640 },
      { wait: 160 },
      wheel(200, 200, -50),
      { wait: 320 },
      { set: { x: 300, y: 300, zoom: 0.8 }, duration: 640 },
      { wait: 160 },
      { zoomTo: 1.2, duration: 320 },
      { wait: 400 },
      { set: { x: 0, y: 0, zoom: 1 }, duration: 320 },
      { set: { x: 10, y: 20, zoom: 1.1 } },
      { wait: 400 },
      { set: { x: -200, y: -100, zoom: 0.7 }, duration: 320 },
      { wait: 96 },
      { down: [100, 100] },
      { move: [180, 160] },
      { up: [180, 160] },
      { wait: 320 },
    ],
  },
  { name: 'random mix, seed 1', options: { translateExtent: extent }, steps: random(1, 120) },
  { name: 'random mix, seed 2', steps: random(2, 120) },
  { name: 'random mix, seed 3, pan on scroll', options: { panOnScroll: true }, steps: random(3, 120) },
];
