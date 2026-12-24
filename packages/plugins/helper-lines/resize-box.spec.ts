import { rectToBox, type Rect } from '@wireloom/kernel';
import * as fc from 'fast-check';
import type { Scene } from './align';
import { everywhere, nowhere, snapResize, type ResizeBounds } from './resize-box';

const rect = (x: number, y: number, width = 100, height = 40): Rect => ({ x, y, width, height });
const still = { start: false, end: false };
const start = { start: true, end: false };
const end = { start: false, end: true };
const free: ResizeBounds = { outer: everywhere, inner: nowhere, keepsRatio: false };
/** One neighbour, away from the box on both axes. Its edges are at 300, 400 and 500, 540. */
const neighbours = [rect(300, 500)];
const resize = (box: Rect, moving: Scene['moving'], bounds: Partial<ResizeBounds> = {}, tolerance = 5) =>
  snapResize({ box, neighbours, moving }, tolerance, { ...free, ...bounds });

describe('snapResize', () => {
  it.each([
    ['right', rect(0, 0, 297, 90), { x: end, y: still }, rect(0, 0, 300, 90)],
    ['left', rect(403, 0, 97, 90), { x: start, y: still }, rect(400, 0, 100, 90)],
    ['bottom', rect(0, 0, 90, 504), { x: still, y: end }, rect(0, 0, 90, 500)],
    ['top', rect(0, 536, 90, 64), { x: still, y: start }, rect(0, 540, 90, 60)],
    ['bottom right', rect(0, 0, 297, 504), { x: end, y: end }, rect(0, 0, 300, 500)],
    ['top left', rect(403, 543, 97, 57), { x: start, y: start }, rect(400, 540, 100, 60)],
  ])('moves the %s and leaves the other sides', (_, box, moving, expected) => {
    expect(resize(box, moving)).toEqual(expected);
  });

  it('snaps no side to a place where it must not be', () => {
    const box = rect(0, 0, 297, 90);
    const moving = { x: end, y: still };
    expect(resize(box, moving, { outer: { ...everywhere, x2: 299 } })).toEqual(box);
    expect(resize(box, moving, { outer: { ...everywhere, x2: 300 } })).toEqual(rect(0, 0, 300, 90));
    const larger = rect(0, 0, 303, 90);
    expect(resize(larger, moving, { inner: { x: 10, y: 10, x2: 301, y2: 80 } })).toEqual(larger);
    expect(resize(rect(293, 0, 10, 90), moving)).toEqual(rect(293, 0, 10, 90));
  });

  it('keeps the ratio: one side snaps and the other one follows', () => {
    const outcome = resize(rect(0, 0, 298, 149), { x: end, y: end }, { keepsRatio: true });
    expect(outcome).toEqual(rect(0, 0, 300, 150));
    const topLeft = resize(rect(403, 200, 200, 100), { x: start, y: start }, { keepsRatio: true });
    expect(topLeft).toEqual(rect(400, 198.5, 203, 101.5));
    // Four to the side would be eight down.
    const tall = rect(0, 0, 296, 592);
    expect(resize(tall, { x: end, y: end }, { keepsRatio: true })).toEqual(tall);
  });

  it('takes the nearer axis when both could snap and only one can', () => {
    const outcome = resize(rect(0, 0, 296, 499), { x: end, y: end }, { keepsRatio: true });
    expect(outcome.height).toBe(500);
    expect(outcome.width).toBeCloseTo((296 / 499) * 500);
  });

  it('keeps every side within the tolerance and the limits, whatever is around', async () => {
    const coordinate = fc.integer({ min: -100, max: 100 });
    const length = fc.integer({ min: 30, max: 150 });
    const anyRect = fc.record({ x: coordinate, y: coordinate, width: length, height: length });
    const side = fc.constantFrom(start, end, still);
    let snapped = 0;
    await fc.assert(
      fc.property(
        anyRect,
        fc.array(anyRect, { maxLength: 6 }),
        fc.record({ x: side, y: side }),
        fc.double({ min: 0, max: 12, noNaN: true }),
        fc.nat(20),
        fc.boolean(),
        (box, around, moving, tolerance, margin, ratio) => {
          const area = rect(box.x - margin, box.y - margin, box.width + 2 * margin, box.height + 2 * margin);
          const outer = rectToBox(area);
          const keepsRatio = ratio && moving.x !== still && moving.y !== still;
          const scene = { box, neighbours: around, moving };
          const outcome = snapResize(scene, tolerance, { outer, inner: nowhere, keepsRatio });
          const sides = ({ x, y, width, height }: Rect) => [x, x + width, y, y + height];
          const moves = [moving.x.start, moving.x.end, moving.y.start, moving.y.end];
          const before = sides(box);
          sides(outcome).forEach((at, index) => {
            const distance = Math.abs(at - (before[index] ?? NaN));
            expect(distance).toBeLessThanOrEqual((moves[index] ? tolerance : 0) + 1e-6);
            if (distance > 1e-6) snapped += 1;
          });
          const corners = rectToBox(outcome);
          expect(Math.min(corners.x - outer.x, corners.y - outer.y)).toBeGreaterThanOrEqual(-1e-6);
          expect(Math.min(outer.x2 - corners.x2, outer.y2 - corners.y2)).toBeGreaterThanOrEqual(-1e-6);
          if (keepsRatio) expect(outcome.width / outcome.height).toBeCloseTo(box.width / box.height, 6);
        },
      ),
      { numRuns: 2000 },
    );
    expect(snapped).toBeGreaterThan(30);
  });
});
