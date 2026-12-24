import {
  GridIndex,
  LinearIndex,
  type Rect,
  type SpatialEntry,
  type SpatialIndex,
  type XYPosition,
} from '@wireloom/kernel';
import * as fc from 'fast-check';
import { DynamicRTree } from './dynamic-r-tree';
import { HierarchicalGrid } from './hierarchical-grid';
import { PackedRTree } from './packed-r-tree';
import { dynamicRTree, hierarchicalGrid, packedRTree } from './public-api';

/*
 * Each index against the `LinearIndex` of the kernel, which looks at everything (US-420-02), and what an answer
 * costs, counted and not timed (US-420-01). The times are in spatial-index.bench.mjs.
 */

type Entry = SpatialEntry<number>;
const entry = (id: string, x: number, y: number, width = 10, height = 10, fields: Partial<Entry> = {}): Entry => ({
  id,
  rect: { x, y, width, height },
  value: 0,
  ...fields,
});
const area = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
const ids = (entries: Iterable<Entry>): string[] => Array.from(entries, ({ id }) => id);

/** An index and the reference, which are given the same. */
class Pair {
  readonly linear = new LinearIndex<number>();
  constructor(readonly index: SpatialIndex<number>) {}

  write(action: (index: SpatialIndex<number>) => void): void {
    action(this.index);
    action(this.linear);
  }

  update(entry: Entry): void {
    this.write((index) => {
      index.update(entry);
    });
  }

  /** Compares an answer with the one of the reference: the same objects in the same order. */
  ask(question: (index: SpatialIndex<number>) => Iterable<Entry | undefined>): void {
    const [actual, expected] = [[...question(this.index)], [...question(this.linear)]];
    // Identity and not equality. The ids are compared for the message.
    expect(actual.map((one) => one?.id)).toEqual(expected.map((one) => one?.id));
    expect(actual.every((one, place) => one === expected[place])).toBe(true);
  }

  askAll(rect: Rect, radius: number): void {
    this.ask((index) => index.search(rect, true));
    this.ask((index) => index.search(rect));
    this.ask((index) => index.at(rect));
    this.ask((index) => [index.nearest(rect, radius)]);
  }
}

// Whole numbers in a small area make entries that touch, coincide and are equally near; the rest is spread out,
// enormous, or no rectangle at all.
const odd = fc.constantFrom(-Infinity, Infinity, NaN, 1e300, -1e300, 2 ** 53, Number.MIN_VALUE, -0);
const coordinate = fc.oneof(
  { weight: 20, arbitrary: fc.integer({ min: -200, max: 200 }) },
  { weight: 4, arbitrary: fc.double({ min: -1e5, max: 1e5, noNaN: true }) },
  { weight: 1, arbitrary: odd },
);
const side = fc.oneof(
  { weight: 20, arbitrary: fc.integer({ min: 0, max: 40 }) },
  { weight: 4, arbitrary: fc.double({ min: 0, max: 60, noNaN: true }) },
  { weight: 1, arbitrary: fc.constantFrom(-10, 5000, 1e6, ...[Infinity, NaN, 1e300, Number.MIN_VALUE]) },
);
const anyRect = fc.record<Rect>({ x: coordinate, y: coordinate, width: side, height: side });
const anyPoint = fc.record<XYPosition>({ x: coordinate, y: coordinate });
const anyRadius = fc.oneof(fc.integer({ min: -1, max: 60 }), fc.double({ min: 0, max: 1e4, noNaN: true }), odd);
const anyId = fc.nat({ max: 150 }).map(String);
const anyEntry = fc.record({
  id: anyId,
  rect: anyRect,
  value: fc.nat(),
  always: fc.constantFrom(...Array.from({ length: 12 }, () => false), undefined, true),
});

type Step = (pair: Pair) => void;
const write =
  (action: (index: SpatialIndex<number>) => void): Step =>
  (pair) => {
    pair.write(action);
  };
const ask =
  (question: (index: SpatialIndex<number>) => Iterable<Entry | undefined>): Step =>
  (pair) => {
    pair.ask(question);
  };
const anyStep = fc.oneof(
  {
    weight: 8,
    arbitrary: fc.tuple(anyEntry, fc.constantFrom('insert' as const, 'update' as const)).map(([one, method]) =>
      write((index) => {
        index[method](one);
      }),
    ),
  },
  {
    weight: 4,
    // What a drag does: the entry is everywhere, moves, and has a place again.
    arbitrary: fc.tuple(anyId, coordinate, coordinate, fc.boolean()).map(([id, x, y, always]): Step => (pair) => {
      const known = pair.linear.get(id);
      if (known) pair.update({ ...known, always, rect: { ...known.rect, x, y } });
    }),
  },
  {
    weight: 4,
    arbitrary: anyId.map((id) =>
      write((index) => {
        index.remove(id);
      }),
    ),
  },
  {
    weight: 1,
    arbitrary: fc.array(anyEntry, { maxLength: 80 }).map((entries) =>
      write((index) => {
        index.load(entries);
      }),
    ),
  },
  {
    weight: 1,
    arbitrary: fc.constant(
      write((index) => {
        index.clear();
      }),
    ),
  },
  { weight: 2, arbitrary: fc.constant(ask((index) => index.entries())) },
  {
    weight: 8,
    arbitrary: fc
      .tuple(anyRect, fc.boolean())
      .map(([rect, partially]) => ask((index) => index.search(rect, partially))),
  },
  { weight: 4, arbitrary: anyPoint.map((point) => ask((index) => index.at(point))) },
  {
    weight: 6,
    arbitrary: fc.tuple(anyPoint, anyRadius).map(([point, radius]) => ask((index) => [index.nearest(point, radius)])),
  },
);

/** Numbers from 0 to 1, the same in every run. */
function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const factories = [
  ['packedRTree', packedRTree],
  ['dynamicRTree', dynamicRTree],
  ['hierarchicalGrid', hierarchicalGrid],
] as const;

describe.each(factories)('%s', (_, create) => {
  const pairOf = (entries: Iterable<Entry> = []): Pair => {
    const pair = new Pair(create<number>());
    const all = [...entries];
    pair.write((index) => {
      index.load(all);
    });
    return pair;
  };

  it('gives the answers of the reference, in its order, after any updates', () =>
    fc.assert(
      fc.property(
        fc.array(anyEntry, { maxLength: 200, size: 'max' }),
        fc.array(anyStep, { maxLength: 80, size: 'max' }),
        (entries, steps) => {
          const pair = pairOf(entries);
          for (const step of steps) step(pair);
        },
      ),
      { seed: 0x1f10, numRuns: 400 },
    ));

  it('is empty at first, and again after the last entry is gone', () => {
    const index = create<number>();
    const isEmpty = (): void => {
      expect(ids(index.entries())).toEqual([]);
      expect(index.search(area(-500, -500, 5000, 5000), true)).toEqual([]);
      expect(index.at({ x: 5, y: 5 })).toEqual([]);
      expect(index.nearest({ x: 0, y: 0 }, Infinity)).toBeUndefined();
    };
    isEmpty();
    const entries = Array.from({ length: 300 }, (__, n) => entry(String(n), n * 12, 0));
    index.load(entries);
    expect(index.search(area(-500, -500, 5000, 5000), true)).toEqual(entries);
    for (const { id } of entries) index.remove(id);
    index.remove('unknown');
    isEmpty();
    index.insert(entry('a', 0, 0));
    expect(ids(index.at({ x: 5, y: 5 }))).toEqual(['a']);
    index.clear();
    isEmpty();
  });

  it('fills the array of the caller and leaves the entries as they are', () => {
    const index = create<number>();
    const one = Object.freeze(entry('a', 0, 0));
    index.load([one, entry('b', 100, 0)]);
    const target = [entry('old', 0, 0), entry('older', 0, 0)];
    expect(index.search(area(-5, -5, 50, 50), true, target)).toBe(target);
    expect(target).toEqual([one]);
    expect(index.get('a')).toBe(one);
  });

  it('answers in the order of a map: a replaced entry keeps its place, one that is added again is last', () => {
    const index = create<number>();
    const everything = area(-10, -10, 200, 200);
    index.load(['a', 'b', 'c'].map((id, n) => entry(id, n * 30, 0)));
    index.update(entry('a', 90, 0));
    index.update(entry('d', 5, 0));
    expect(ids(index.search(everything))).toEqual(['a', 'b', 'c', 'd']);
    index.remove('a');
    index.insert(entry('a', 0, 0));
    expect(ids(index.search(everything))).toEqual(['b', 'c', 'd', 'a']);
    expect(ids(index.entries())).toEqual(['b', 'c', 'd', 'a']);
  });

  it('agrees with the reference while a diagram is measured, dragged, extended and taken apart', () => {
    const pair = pairOf();
    const random = sequence(4);
    const place = (n: number): [number, number] => [(n % 40) * 250, Math.floor(n / 40) * 120];
    const askAround = (times: number): void => {
      for (let n = 0; n < times; n++) pair.askAll(area(random() * 9000, random() * 9000, 1280, 720), 100);
    };
    // Nothing has a size before it is measured.
    for (let n = 0; n < 1600; n++) pair.update(entry(String(n), ...place(n), 0, 0, { always: true }));
    askAround(3);
    for (let n = 0; n < 1600; n++) pair.update(entry(String(n), ...place(n), 150, 40 + (n % 7)));
    askAround(20);
    // A few at a time, so that an index can take them in one by one.
    for (let n = 0; n < 1600; n += 3) {
      const [x, y] = place(n);
      pair.update(entry(String(n), x + n, y - 35.5, 150, 40 + (n % 7)));
      if (n % 10 === 0) askAround(1);
    }
    for (let n = 1600; n < 2600; n++) {
      pair.update(entry(String(n), ...place(n), 150, 40));
      if (n % 10 === 0) askAround(1);
    }
    for (let n = 0; n < 2600; n += n % 7 === 0 ? 1 : 2) {
      pair.write((index) => {
        index.remove(String(n));
      });
      if (n % 10 === 0) askAround(1);
    }
    askAround(20);
  });

  it('takes thousands of entries in the same place, and lets them go apart', () => {
    const pair = pairOf(Array.from({ length: 3000 }, (__, n) => entry(String(n), 0, 0, 150, 40)));
    pair.askAll(area(10, 10, 10, 10), 5);
    for (let n = 0; n < 3000; n++) {
      pair.update(entry(String(n), (n % 60) * 200, Math.floor(n / 60) * 100, 150, 40));
      if (n % 100 === 0) pair.askAll(area(n, n, 500, 500), 50);
    }
    pair.askAll(area(2000, 1000, 900, 900), 500);
  });

  it('finds what is far out and what is enormous, next to the rest', () => {
    const rest = Array.from({ length: 500 }, (__, n) => entry(String(n), (n % 25) * 200, Math.floor(n / 25) * 100));
    const pair = pairOf([
      ...rest,
      entry('far', 1e9, -1e9, 100, 100),
      entry('huge', -1e8, -1e8, 2e8, 2e8),
      entry('very far', 1e15, 1e15, 100, 100),
      entry('beyond numbers', 1e308, 1e308, 1e308, 1e-10),
    ]);
    for (const [x, y] of [
      [0, 0],
      [1e9, -1e9],
      [1e15, 1e15],
      [-1e8, 0],
      [1e308, 1e308],
    ] as const) {
      pair.askAll(area(x - 10, y - 10, 400, 400), 100);
    }
    pair.askAll(area(-Infinity, -Infinity, Infinity, Infinity), Infinity);
    pair.askAll(area(-1e300, -1e300, 2e300, 2e300), Infinity);
  });

  it('finds an entry whose far corner is rounded up to the next cell', () => {
    // Enough of the same size elsewhere, so that no index looks at all of them.
    const others = Array.from({ length: 200 }, (__, n) => entry(String(n), 1000 + n * 64, 0, 64, 64));
    const pair = pairOf([entry('a', -Number.MIN_VALUE, -1e-20, 64, 64), ...others]);
    expect(ids(pair.linear.at({ x: 64, y: 64 }))).toEqual(['a']);
    pair.askAll(area(64, 64, 1, 1), 1);
  });
});

/*
 * The cost of an answer. Each subclass counts the boxes it compares with the area. The default index is counted by
 * the entries whose rectangle it reads, which leaves out the cells it looks at, so it can only look better.
 */
let looked = 0;
class CountedPackedRTree extends PackedRTree<number> {
  protected override descend(...args: Parameters<PackedRTree<number>['descend']>): void {
    const [height, from, to] = args;
    if (height >= 0) looked += to - from;
    super.descend(...args);
  }
}
class CountedDynamicRTree extends DynamicRTree<number> {
  protected override descend(...args: Parameters<DynamicRTree<number>['descend']>): void {
    looked += args[0].children.length;
    super.descend(...args);
  }
}
class CountedHierarchicalGrid extends HierarchicalGrid<number> {
  protected override follow(...args: Parameters<HierarchicalGrid<number>['follow']>): void {
    // A cell without an item is looked at too.
    looked += 1;
    for (let item = args[0]?.next; item; item = item.next) looked += 1;
    super.follow(...args);
  }
}

const read = new Set<string>();
/** An entry that says when its rectangle is read. */
const counted = (id: number, rect: Rect): Entry => ({
  id: String(id),
  value: 0,
  get rect() {
    read.add(this.id);
    return rect;
  },
});

const COUNT = 100_000;

/** Nodes in columns and rows. */
const regular = (): Rect[] =>
  Array.from({ length: COUNT }, (_, n) => area((n % 400) * 200, Math.floor(n / 400) * 100, 150, 40));

/** Clusters of very different size, crowded in the middle and far apart. */
function skewed(): Rect[] {
  const random = sequence(1);
  const clusters = Array.from({ length: 100 }, () => ({ x: random() * 1e6, y: random() * 1e6 }));
  const offset = (): number => (random() + random() + random() - 1.5) * 3000;
  return Array.from({ length: COUNT }, () => {
    const { x, y } = clusters[Math.floor(100 ** random()) - 1] ?? { x: 0, y: 0 };
    return area(x + offset(), y + offset(), 150, 40 + random() * 40);
  });
}

/** Leaves, each 25 of them in a group, each 16 groups in a larger one, and so on. */
const nested = (): Rect[] =>
  [
    [96_000, 200],
    [3840, 1000],
    [240, 4000],
    [15, 16_000],
  ].flatMap(([count = 0, width = 0]) => {
    const columns = Math.ceil(Math.sqrt(count));
    const at = (n: number): Rect =>
      area((n % columns) * width, Math.floor(n / columns) * width, width * 0.95, width * 0.95);
    return Array.from({ length: count }, (_, n) => at(n));
  });

describe.each([
  ['the packed R-tree on a regular diagram', regular, 150, 0, () => new CountedPackedRTree()],
  ['the dynamic R-tree on a skewed layout', skewed, 150, 0, () => new CountedDynamicRTree()],
  // The default index looks at each of the 255 groups that are too large for its cells, whatever the question is.
  ['the hierarchical grid on groups in groups', nested, 50, 250, () => new CountedHierarchicalGrid()],
] as const)('100k entries: %s', (_, shape, most, byDefault, create) => {
  const rects = shape();
  const entries = rects.map((rect, id) => counted(id, rect));
  const index: SpatialIndex<number> = create();
  const grid = new GridIndex<number>();
  index.load(entries);
  grid.load(entries);
  index.at({ x: 0, y: 0 });
  /** What a question costs in the middle, asked at the places of 200 entries. */
  const costOf = (asked: SpatialIndex<number>, question: (of: SpatialIndex<number>, at: Rect) => void): number => {
    looked = 0;
    let reads = 0;
    const random = sequence(9);
    for (let n = 0; n < 200; n++) {
      read.clear();
      question(asked, rects[Math.floor(random() * rects.length)] ?? area(0, 0, 0, 0));
      reads += read.size;
    }
    return (asked === grid ? reads : looked) / 200;
  };

  it('finds what is at the pointer without looking at much else', () => {
    const search = (of: SpatialIndex<number>, { x, y }: Rect): void => {
      of.search(area(x - 20, y - 20, 40, 40), true);
    };
    const nearest = (of: SpatialIndex<number>, { x, y }: Rect): void => {
      of.nearest({ x: x - 10, y: y - 10 }, 20);
    };
    expect(costOf(index, search)).toBeLessThan(most);
    expect(costOf(index, nearest)).toBeLessThan(most);
    expect(costOf(grid, search)).toBeGreaterThan(byDefault);
  });

  it('reads no other entry when one is changed, added or removed', () => {
    const moved = (id: number, by: number): Entry => {
      const { x, y, width, height } = rects[id] ?? area(0, 0, 0, 0);
      return counted(id, area(x + by, y, width, height));
    };
    read.clear();
    index.update(moved(50_200, 10));
    index.update(moved(50_200, 5000));
    index.remove('7');
    index.insert(moved(7, 0));
    expect([...read]).toEqual(['50200', '7']);
  });
});
