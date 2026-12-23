import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Rect, XYPosition } from '../model/index.js';
import { checkProperty } from '../testing/property.js';
import { GridIndex, LinearIndex, type SpatialEntry, type SpatialIndex } from './index.js';

type Entry = SpatialEntry<number>;
const entry = (id: string, x: number, y: number, width = 10, height = 10, fields: Partial<Entry> = {}): Entry => ({
  id,
  rect: { x, y, width, height },
  value: 0,
  ...fields,
});
const ids = (entries: Iterable<Entry>): string[] => Array.from(entries, ({ id }) => id);
const area = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

describe.each([
  ['LinearIndex', () => new LinearIndex<number>()],
  ['GridIndex', () => new GridIndex<number>()],
])('%s', (_, create: () => SpatialIndex<number>) => {
  const filled = (...entries: Entry[]): SpatialIndex<number> => {
    const index = create();
    index.load(entries);
    return index;
  };

  it('is empty at first', () => {
    const index = create();
    expect(ids(index.entries())).toEqual([]);
    expect(index.search(area(0, 0, 100, 100), true)).toEqual([]);
    expect(index.at({ x: 0, y: 0 })).toEqual([]);
    expect(index.nearest({ x: 0, y: 0 }, Infinity)).toBeUndefined();
  });

  it('inserts, updates, removes and clears', () => {
    const index = create();
    const a = entry('a', 0, 0);
    index.insert(a);
    index.insert(entry('b', 100, 0));
    expect(index.get('a')).toBe(a);
    expect(index.get('c')).toBeUndefined();

    index.update(entry('a', 200, 0));
    expect(ids(index.search(area(-5, -5, 50, 50), true))).toEqual([]);
    expect(ids(index.search(area(195, -5, 50, 50), true))).toEqual(['a']);

    index.remove('a');
    index.remove('unknown');
    expect(ids(index.entries())).toEqual(['b']);
    expect(ids(index.search(area(195, -5, 50, 50), true))).toEqual([]);

    index.clear();
    expect(ids(index.entries())).toEqual([]);
    expect(ids(index.search(area(-500, -500, 1000, 1000), true))).toEqual([]);
    index.insert(a);
    expect(ids(index.at({ x: 5, y: 5 }))).toEqual(['a']);
  });

  it('adds the loaded entries to those that are there', () => {
    const index = filled(entry('a', 0, 0));
    index.load([entry('b', 0, 0), entry('a', 50, 0)]);
    expect(ids(index.entries())).toEqual(['a', 'b']);
    expect(index.get('a')?.rect.x).toBe(50);
  });

  it('answers in the order of a map: a replaced entry keeps its place, an entry added again is last', () => {
    const index = filled(entry('a', 0, 0), entry('b', 30, 0), entry('c', 60, 0));
    const everything = area(-10, -10, 200, 200);
    index.update(entry('a', 90, 0));
    index.insert(entry('b', 31, 0));
    index.update(entry('d', 5, 0));
    expect(ids(index.search(everything))).toEqual(['a', 'b', 'c', 'd']);
    index.remove('a');
    index.insert(entry('a', 0, 0));
    expect(ids(index.search(everything))).toEqual(['b', 'c', 'd', 'a']);
    expect(ids(index.search(everything))).toEqual(['b', 'c', 'd', 'a']);
    expect(ids(index.entries())).toEqual(['b', 'c', 'd', 'a']);
  });

  it('finds what overlaps a rectangle, or only what is completely inside it', () => {
    const index = filled(
      entry('inside', 10, 10),
      entry('across', 45, 10),
      entry('beside', 50, 30),
      entry('far', 90, 90),
    );
    expect(ids(index.search(area(0, 0, 50, 50), true))).toEqual(['inside', 'across']);
    expect(ids(index.search(area(0, 0, 50, 50), false))).toEqual(['inside']);
    expect(ids(index.search(area(0, 0, 50, 50)))).toEqual(['inside']);
  });

  it('finds an entry without an area and one marked `always` in every rectangle, but not at every point', () => {
    const index = filled(entry('line', 500, 500, 100, 0), entry('dragged', 900, 0, 10, 10, { always: true }));
    expect(ids(index.search(area(0, 0, 10, 10), true))).toEqual(['line', 'dragged']);
    expect(ids(index.search(area(0, 0, 10, 10), false))).toEqual(['line', 'dragged']);
    expect(ids(index.at({ x: 0, y: 0 }))).toEqual([]);
    expect(ids(index.at({ x: 550, y: 500 }))).toEqual(['line']);
    expect(index.nearest({ x: 0, y: 0 }, 100)).toBeUndefined();
  });

  it('fills the array of the caller', () => {
    const index = filled(entry('a', 0, 0), entry('b', 100, 0));
    const target = [entry('old', 0, 0), entry('older', 0, 0)];
    expect(index.search(area(-5, -5, 50, 50), true, target)).toBe(target);
    expect(ids(target)).toEqual(['a']);
  });

  it('finds what is under a point, edges included', () => {
    const index = filled(entry('a', 0, 0), entry('b', 10, 0), entry('c', 30, 0));
    expect(ids(index.at({ x: 10, y: 10 }))).toEqual(['a', 'b']);
    expect(ids(index.at({ x: 25, y: 5 }))).toEqual([]);
  });

  it('finds the nearest entry within a radius, the first of several', () => {
    const index = filled(entry('far', 100, 0), entry('left', -20, 0), entry('right', 20, 0));
    const point = { x: 5, y: 5 };
    expect(index.nearest(point, 14.9)).toBeUndefined();
    expect(index.nearest(point, 15)?.id).toBe('left');
    expect(index.nearest(point, Infinity)?.id).toBe('left');
    expect(index.nearest({ x: 6, y: 5 }, 100)?.id).toBe('right');
    expect(index.nearest(point, -1)).toBeUndefined();
    expect(index.nearest(point, NaN)).toBeUndefined();
  });
});

// Whole numbers in a small area make entries that touch, coincide and are equally near; the rest
// is spread out, enormous, or no rectangle at all.
const near = fc.integer({ min: -200, max: 200 });
const wide = fc.double({ min: -1e5, max: 1e5, noNaN: true });
const odd = fc.constantFrom(-Infinity, Infinity, NaN, 1e300, -1e300, 2 ** 53, Number.MIN_VALUE, -0);
const coordinate = fc.oneof(
  { weight: 20, arbitrary: near },
  { weight: 4, arbitrary: wide },
  { weight: 1, arbitrary: odd },
);
const side = fc.oneof(
  { weight: 20, arbitrary: fc.integer({ min: 0, max: 40 }) },
  { weight: 4, arbitrary: fc.double({ min: 0, max: 60, noNaN: true }) },
  { weight: 1, arbitrary: fc.constantFrom(-10, 5000, 1e6, ...[Infinity, NaN, 1e300, Number.MIN_VALUE]) },
);
const anyRect = fc.record<Rect>({ x: coordinate, y: coordinate, width: side, height: side });
const anyEntry = (highest: number): fc.Arbitrary<Entry> =>
  fc.record({
    id: fc.nat({ max: highest }).map(String),
    rect: anyRect,
    value: fc.nat(),
    always: fc.oneof({ weight: 15, arbitrary: fc.constant(false) }, { weight: 1, arbitrary: fc.constant(true) }),
  });
const anyPoint = fc.record<XYPosition>({ x: coordinate, y: coordinate });
const anyRadius = fc.oneof(fc.integer({ min: 0, max: 60 }), fc.double({ min: 0, max: 1e4, noNaN: true }), odd);

type Step =
  | { do: 'insert' | 'update'; entry: Entry }
  | { do: 'load'; entries: Entry[] }
  | { do: 'remove'; id: string }
  | { do: 'clear' }
  | { do: 'search'; rect: Rect; partially: boolean }
  | { do: 'at'; point: XYPosition }
  | { do: 'nearest'; point: XYPosition; radius: number };

const steps = (highest: number): fc.Arbitrary<Step> =>
  fc.oneof(
    {
      weight: 8,
      arbitrary: fc.record({ do: fc.constantFrom('insert' as const, 'update' as const), entry: anyEntry(highest) }),
    },
    {
      weight: 3,
      arbitrary: fc.record({ do: fc.constant('remove' as const), id: fc.nat({ max: highest }).map(String) }),
    },
    {
      weight: 1,
      arbitrary: fc.record({
        do: fc.constant('load' as const),
        entries: fc.array(anyEntry(highest), { maxLength: 40 }),
      }),
    },
    { weight: 1, arbitrary: fc.constant({ do: 'clear' as const }) },
    { weight: 8, arbitrary: fc.record({ do: fc.constant('search' as const), rect: anyRect, partially: fc.boolean() }) },
    { weight: 4, arbitrary: fc.record({ do: fc.constant('at' as const), point: anyPoint }) },
    {
      weight: 6,
      arbitrary: fc.record({ do: fc.constant('nearest' as const), point: anyPoint, radius: anyRadius }),
    },
  );

/** Runs one step; a query returns its answer, everything else the content of the index. */
function run(index: SpatialIndex<number>, step: Step): readonly (Entry | undefined)[] {
  switch (step.do) {
    case 'insert':
    case 'update':
      index[step.do](step.entry);
      break;
    case 'load':
      index.load(step.entries);
      break;
    case 'remove':
      index.remove(step.id);
      break;
    case 'clear':
      index.clear();
      break;
    case 'search':
      return index.search(step.rect, step.partially);
    case 'at':
      return index.at(step.point);
    case 'nearest':
      return [index.nearest(step.point, step.radius)];
  }
  return [...index.entries()];
}

describe('GridIndex against LinearIndex', () => {
  it('gives the same answers in the same order after any updates', () =>
    checkProperty(
      fc.property(
        fc.array(anyEntry(150), { maxLength: 200, size: 'max' }),
        fc.array(steps(150), { maxLength: 60, size: 'max' }),
        (entries, list) => {
          const grid = new GridIndex<number>();
          const linear = new LinearIndex<number>();
          grid.load(entries);
          linear.load(entries);
          for (const step of list) {
            const expected = run(linear, step);
            const actual = run(grid, step);
            // Identity, not equality: both return the objects they were given.
            expect(actual.length).toBe(expected.length);
            expect(actual.every((item, place) => item === expected[place])).toBe(true);
          }
        },
      ),
      { numRuns: 400 },
    ));

  it('gives the same answers for rectangles with a negative size', () => {
    const entries = [entry('ok', 0, 0), entry('negative', 50, 50, -10, -10), entry('wide', 90, 0, 10, -10)];
    const grid = new GridIndex<number>();
    const linear = new LinearIndex<number>();
    for (const index of [grid, linear]) index.load(entries);
    for (const point of [
      { x: 45, y: 45 },
      { x: 0, y: 0 },
      { x: 95, y: 0 },
    ]) {
      expect(grid.nearest(point, 30)).toBe(linear.nearest(point, 30));
      expect(grid.at(point)).toEqual(linear.at(point));
    }
    expect(linear.nearest({ x: 45, y: 45 }, 30)?.id).toBe('negative');
    expect(ids(grid.search(area(0, 0, 60, 60)))).toEqual(ids(linear.search(area(0, 0, 60, 60))));
  });

  it('gives the same answers for a diagram that is moved and measured', () => {
    const grid = new GridIndex<number>();
    const linear = new LinearIndex<number>();
    const both = [grid, linear];
    const at = (n: number): [number, number] => [(n % 40) * 250, Math.floor(n / 40) * 120];
    const write = (next: Entry): void => {
      for (const index of both) index.update(next);
    };
    for (let n = 0; n < 1600; n++) write(entry(String(n), ...at(n), 0, 0));
    // Measuring gives every entry its size, dragging moves every third one.
    for (let n = 0; n < 1600; n++) write(entry(String(n), ...at(n), 150, 40 + (n % 7)));
    for (let n = 0; n < 1600; n += 3) {
      const [x, y] = at(n);
      write(entry(String(n), x + n, y - 35.5, 150, 40 + (n % 7)));
    }
    for (let n = 0; n < 300; n++) {
      const [x, y] = [(n * 37) % 9000, (n * 53) % 4500];
      for (const partially of [true, false]) {
        const rect = area(x, y, 1280, 720);
        expect(ids(grid.search(rect, partially))).toEqual(ids(linear.search(rect, partially)));
      }
      expect(ids(grid.at({ x, y }))).toEqual(ids(linear.at({ x, y })));
      expect(grid.nearest({ x, y }, 100)).toBe(linear.nearest({ x, y }, 100));
    }
  });
});

describe('GridIndex on 100k entries', () => {
  /** Counts how often the rectangle of each entry is read. */
  let reads = new Map<string, number>();
  const make = (id: number, x: number, width = 150): Entry => ({
    id: String(id),
    value: 0,
    get rect() {
      reads.set(this.id, (reads.get(this.id) ?? 0) + 1);
      return { x, y: Math.floor(id / 400) * 100, width, height: 40 };
    },
  });
  /** Runs an action and returns which entries it looked at. */
  const visitedBy = (action: () => void): string[] => {
    reads = new Map();
    action();
    return [...reads.keys()];
  };
  const index = new GridIndex<number>();
  const entries = Array.from({ length: 100_000 }, (_, id) => make(id, (id % 400) * 200));

  it('looks at no other entry when one is added, updated or removed', () => {
    expect(
      visitedBy(() => {
        index.load(entries);
      }).length,
    ).toBe(100_000);
    expect(
      visitedBy(() => {
        index.update(make(50_200, 12_345));
      }),
    ).toEqual(['50200']);
    expect(
      visitedBy(() => {
        index.update(make(50_200, 40_000, 400));
      }),
    ).toEqual(['50200']);
    expect(
      visitedBy(() => {
        index.update(make(50_200, 40_000));
      }),
    ).toEqual(['50200']);
    expect(
      visitedBy(() => {
        index.remove('7');
      }),
    ).toEqual([]);
    expect(
      visitedBy(() => {
        index.insert(make(7, 1400));
      }),
    ).toEqual(['7']);
  });

  it('answers a query by looking at what is near it', () => {
    let found: Entry[] = [];
    const inViewport = visitedBy(() => (found = index.search(area(20_000, 10_000, 1920, 1080), true)));
    expect(found.length).toBe(10 * 11);
    expect(inViewport.length).toBeLessThan(250);
    const nearby = visitedBy(
      () => (found = [index.nearest({ x: 19_990, y: 10_020 }, 20)].filter((one) => one !== undefined)),
    );
    expect(ids(found)).toEqual(['40100']);
    expect(nearby.length).toBeLessThan(30);
    const under = visitedBy(() => (found = index.at({ x: 20_005, y: 10_005 })));
    expect(ids(found)).toEqual(['40100']);
    expect(under.length).toBeLessThan(30);
  });
});
