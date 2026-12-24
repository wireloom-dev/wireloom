import type { Rect } from '@wireloom/kernel';
import * as fc from 'fast-check';
import { findGuides, findOffset, type Axis, type Guide, type Scene } from './align';

const rect = (x: number, y: number, width = 100, height = 40): Rect => ({ x, y, width, height });
const both = { start: true, end: true };
const drag = (box: Rect, ...neighbours: Rect[]): Scene => ({ box, neighbours, moving: { x: both, y: both } });
const moved = (box: Rect, axis: Axis, offset = 0): Rect => ({ ...box, [axis]: box[axis] + offset });
/** What a guide is, without where it ends. */
const kinds = (guides: readonly Guide[]) =>
  guides.map(({ kind, axis, from }) => [kind, axis === 'x' ? from.x : from.y]);

/** Dense enough that most boxes have something near. */
const coordinate = fc.oneof(fc.integer({ min: -200, max: 200 }), fc.double({ min: -200, max: 200, noNaN: true }));
const length = fc.oneof(fc.integer({ min: 30, max: 150 }), fc.double({ min: 30, max: 150, noNaN: true }));
const anyRect = fc.record({ x: coordinate, y: coordinate, width: length, height: length });
const anyScene = fc.record({
  box: anyRect,
  neighbours: fc.array(anyRect, { maxLength: 8 }),
  moving: fc.constantFrom(both, { start: true, end: false }, { start: false, end: true }).map((x) => ({ x, y: both })),
});
const anyTolerance = fc.double({ min: 0, max: 12, noNaN: true });

describe('findOffset', () => {
  it.each([
    ['left to left', rect(3, 200), rect(0, 0), -3],
    ['right to right', rect(-46, 200, 150), rect(0, 0), -4],
    ['left to right', rect(98, 200), rect(0, 0), 2],
    ['centre to centre', rect(28, 200, 40), rect(0, 0), 2],
    ['left to centre', rect(54, 200, 400), rect(0, 0), -4],
  ])('snaps %s', (_, box, neighbour, offset) => {
    expect(findOffset(drag(box, neighbour), 'x', 5)).toBe(offset);
  });

  it('takes the nearest of several places', () => {
    expect(findOffset(drag(rect(3, 200), rect(0, 0), rect(5, 400)), 'x', 5)).toBe(2);
    expect(findOffset(drag(rect(3, 200), rect(5, 400), rect(0, 0)), 'x', 5)).toBe(2);
  });

  it('is 0 for a box that is in line, and nothing for one with nobody near', () => {
    expect(findOffset(drag(rect(0, 200), rect(0, 0)), 'x', 5)).toBe(0);
    expect(findOffset(drag(rect(6, 200, 77), rect(0, 0)), 'x', 5)).toBeUndefined();
    expect(findOffset(drag(rect(0, 0)), 'x', 5)).toBeUndefined();
  });

  it('knows no tolerance that is no number', () => {
    expect(findOffset(drag(rect(1, 200), rect(0, 0)), 'x', NaN)).toBeUndefined();
  });

  // The boxes are 60 wide, so that no edge and no centre of theirs is near one of the others.
  it.each([
    ['as the two before', rect(273, 5, 63), [rect(0, 0), rect(130, 0, 110)], -3],
    ['as the two behind', rect(-90, 5, 63), [rect(0, 0), rect(130, 0, 110)], -3],
    ['the same on both sides', rect(182, 5, 63), [rect(0, 0), rect(330, 0)], 1.5],
  ])('makes gaps equal: %s', (_, box, neighbours, offset) => {
    const scene = drag(box, ...neighbours);
    expect(findOffset(scene, 'x', 5)).toBe(offset);
    const guides = findGuides(scene, 'x', moved(box, 'x', offset));
    expect(guides.map(({ kind }) => kind)).toEqual(['gap', 'gap']);
    const [first, second] = guides.map(({ from, to }) => to.x - from.x);
    expect(first).toBeCloseTo(second ?? 0);
  });

  it('makes gaps equal in a column too', () => {
    const scene = drag(rect(7, 143, 77), rect(0, 0), rect(0, 70));
    expect(findOffset(scene, 'y', 5)).toBe(-3);
    const [first, second] = findGuides(scene, 'y', rect(7, 140, 77));
    expect(first).toEqual({ kind: 'gap', axis: 'y', from: { x: 50, y: 40 }, to: { x: 50, y: 70 } });
    expect(second).toMatchObject({ kind: 'gap', from: { y: 110 }, to: { y: 140 } });
  });

  it('does not count a box around the others as one beside them', () => {
    const parent = rect(-50, -50, 900, 300);
    const scene = drag(rect(273, 5, 63), parent, rect(0, 0), rect(130, 0, 110));
    expect(findOffset(scene, 'x', 5)).toBe(-3);
  });

  it('makes no gap out of boxes that touch or overlap', () => {
    expect(findOffset(drag(rect(222, 5, 63), rect(0, 0), rect(100, 0, 111)), 'x', 12)).toBe(-11);
    expect(findOffset(drag(rect(272, 5, 63), rect(0, 0), rect(90, 0, 111)), 'x', 4)).toBeUndefined();
  });

  it('never goes farther than the tolerance, and what it finds has a guide', async () => {
    let found = 0;
    await fc.assert(
      fc.property(anyScene, anyTolerance, fc.constantFrom<Axis>('x', 'y'), (scene, tolerance, axis) => {
        const offset = findOffset(scene, axis, tolerance);
        if (offset === undefined) return;
        found += 1;
        expect(Math.abs(offset)).toBeLessThanOrEqual(tolerance);
        const { box, moving } = scene;
        const { start, end } = moving[axis];
        const size = axis === 'x' ? 'width' : 'height';
        const placed = {
          ...box,
          [axis]: box[axis] + (start ? offset : 0),
          [size]: box[size] + (start === end ? 0 : end ? offset : -offset),
        };
        expect(findGuides(scene, axis, placed)).not.toEqual([]);
        // Nothing nearer was left out.
        expect(findOffset(scene, axis, Math.abs(offset) * 0.999 - 1e-9)).toBeUndefined();
      }),
      { numRuns: 2000 },
    );
    expect(found).toBeGreaterThan(200);
  });

  it('changes nothing without a neighbour in reach', async () => {
    await fc.assert(
      fc.property(anyScene, anyTolerance, (scene, tolerance) => {
        const { x, width } = scene.box;
        // Every neighbour ends before the box and its tolerance begin. One alone makes no gap.
        const neighbours = scene.neighbours.slice(0, 1).map((one) => ({ ...one, x: x - one.width - tolerance - 1 }));
        expect(findOffset({ ...scene, neighbours }, 'x', tolerance)).toBeUndefined();
        const right = neighbours.map((one) => ({ ...one, x: x + width + tolerance + 1 }));
        expect(findOffset({ ...scene, neighbours: right }, 'x', tolerance)).toBeUndefined();
        expect(findGuides({ ...scene, neighbours }, 'x', scene.box)).toEqual([]);
      }),
      { numRuns: 500 },
    );
  });
});

describe('findGuides', () => {
  it('draws one line for an edge, as long as everything on it', () => {
    const scene = drag(rect(0, 200, 77), rect(0, 0), rect(-30, 400, 30));
    expect(findGuides(scene, 'x', scene.box)).toEqual([
      { kind: 'line', axis: 'x', from: { x: 0, y: 0 }, to: { x: 0, y: 440 } },
    ]);
  });

  it('draws both edges of a box of the same size, and no centre with them', () => {
    const scene = drag(rect(0, 200), rect(0, 0));
    expect(kinds(findGuides(scene, 'x', scene.box))).toEqual([
      ['line', 0],
      ['line', 100],
    ]);
  });

  it('draws the centre when no edge is in line', () => {
    const scene = drag(rect(20, 200, 60), rect(0, 0));
    expect(kinds(findGuides(scene, 'x', scene.box))).toEqual([['line', 50]]);
  });

  it('draws each gap of a row once', () => {
    const scene = drag(rect(200, 0), rect(0, 0, 50), rect(100, 0, 50), rect(350, 0, 50), rect(450, 0, 50));
    expect(findGuides(scene, 'x', scene.box).filter(({ kind }) => kind === 'gap')).toHaveLength(4);
  });

  it('looks at the side that moves only', () => {
    const neighbours = [rect(0, 0), rect(300, 0)];
    const scene: Scene = { box: rect(0, 200, 300), neighbours, moving: { x: { start: false, end: true }, y: both } };
    expect(kinds(findGuides(scene, 'x', scene.box))).toEqual([['line', 300]]);
  });
});
