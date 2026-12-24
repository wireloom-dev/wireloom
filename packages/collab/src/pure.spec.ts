import { check, fieldAt } from './check';
import { colorOf, textOn } from './colors';
import { changesTo, namesIn } from './fields';
import { byPlace, place, type Placed } from './order';
import { same } from './same';
import { seedId } from './seed-id';
import { visibleOf } from './visible';

describe('same()', () => {
  it('compares plain data by its content, and anything else by itself', () => {
    const action = (): void => undefined;
    expect(same({ a: [1, { b: NaN }], action }, { action, a: [1, { b: NaN }] })).toBe(true);
    expect(same([1, 2], [1])).toBe(false);
    expect(same([1], { 0: 1 })).toBe(false);
    expect(same({ a: undefined }, { b: undefined })).toBe(false);
    expect(same({ a: 1 }, null)).toBe(false);
    expect(same(new Date(0), new Date(0))).toBe(false);
  });
});

describe('place()', () => {
  const after = (ids: readonly string[], before: Record<string, number>): string[] => {
    const next = place(ids, (id) => before[id]);
    return ids
      .map((id): Placed => [id, next.get(id) ?? before[id] ?? NaN])
      .sort(byPlace)
      .map(([id]) => id);
  };

  it('writes only what moves, before, between and behind the others', () => {
    const before = { a: 0, b: 1, c: 2, d: 3 };
    const orderOf = (id: string) => (before as Record<string, number>)[id];
    expect([...place(['a', 'b', 'c', 'd'], orderOf)]).toEqual([]);
    expect([...place(['d', 'a', 'b', 'c'], orderOf)]).toEqual([['d', -1]]);
    expect([...place(['a', 'x', 'y', 'b', 'c', 'd'], orderOf).keys()]).toEqual(['x', 'y']);
    expect([...place(['a', 'b', 'c', 'd', 'x'], orderOf)]).toEqual([['x', 4]]);
    expect([...place(['x', 'y'], orderOf)]).toEqual([
      ['x', 0],
      ['y', 1],
    ]);
    expect(after(['c', 'x', 'a', 'd', 'b'], before)).toEqual(['c', 'x', 'a', 'd', 'b']);
  });

  it('writes all when there is no number between two any more', () => {
    const between = { a: 1, b: 1 + Number.EPSILON };
    expect(after(['a', 'x', 'b'], between)).toEqual(['a', 'x', 'b']);
    // The same number twice: the ids decide, and nothing fits between the two.
    expect(after(['a', 'x', 'b'], { a: 5, b: 5 })).toEqual(['a', 'x', 'b']);
    expect(after(['x', 'a'], { a: Number.MAX_VALUE })).toEqual(['x', 'a']);
  });
});

describe('visibleOf()', () => {
  const nodes = (parents: Record<string, string | null>) =>
    new Map(Object.entries(parents).map(([id, parent]) => [id, { on: parent === null ? [] : [parent] }]));

  it('hides what hangs on something that is not there', () => {
    const {
      nodes: shown,
      edges,
      loose,
    } = visibleOf(
      nodes({ a: null, b: 'a', c: 'gone', d: 'c' }),
      new Map([
        ['ab', { on: ['a', 'b'] }],
        ['ad', { on: ['a', 'd'] }],
      ]),
    );
    expect([...shown]).toEqual(['a', 'b']);
    expect([...edges]).toEqual(['ab']);
    expect(loose.size).toBe(0);
  });

  it('cuts a cycle at its first id, wherever it begins to look', () => {
    for (const ids of [
      ['x', 'c', 'a', 'b'],
      ['b', 'a', 'c', 'x'],
    ]) {
      const parents: Record<string, string> = { a: 'b', b: 'c', c: 'a', x: 'c' };
      const { nodes: shown, loose } = visibleOf(
        nodes(Object.fromEntries(ids.map((id) => [id, parents[id] ?? '']))),
        new Map(),
      );
      expect([...shown].sort()).toEqual(['a', 'b', 'c', 'x']);
      expect([...loose]).toEqual(['a']);
    }
    expect([...visibleOf(nodes({ a: 'a' }), new Map()).loose]).toEqual(['a']);
  });
});

describe('fields', () => {
  it('knows what each change writes', () => {
    const id = 'a';
    expect(namesIn({ id, type: 'select', selected: true })).toEqual(new Set());
    expect(namesIn({ id, type: 'position', dragging: true })).toEqual(new Set());
    expect(namesIn({ id, type: 'dimensions', dimensions: { width: 1, height: 1 } })).toEqual(new Set());
    expect(namesIn({ id, type: 'data', data: { b: 1 } })).toEqual(new Set(['data.b']));
    expect(namesIn({ id, type: 'data', data: {}, replace: true })).toEqual(new Set(['data']));
    expect(namesIn({ id, type: 'update', item: { selected: true, zIndex: 1 }, unset: ['data'] })).toEqual(
      new Set(['zIndex', 'data']),
    );
    expect(namesIn({ id, type: 'add', item: { id, position: { x: 0, y: 0 }, data: {} } })).toBeUndefined();
  });

  it('changes nothing that is so already', () => {
    const node = { id: 'a', position: { x: 0, y: 0 }, data: { a: [1] }, selected: true };
    const shared = new Map<string, unknown>([
      ['position', { x: 0, y: 0 }],
      ['data.a', [1]],
    ]);
    expect(changesTo(node, shared)).toEqual([]);
  });
});

it('check() refuses all of them when something is wrong with the list, and names fields with a slash', () => {
  const endless: unknown[] = [];
  endless.push(endless);
  const { values, problems } = check('node', [{ id: 'a', position: { x: 0, y: 0 }, data: { a: endless } }]);
  expect(values).toEqual([undefined]);
  expect(problems.size).toBe(1);
  expect(fieldAt({ path: '/data/a~1b~0c/0', message: '' })).toBe('data.a/b~c');
  expect(fieldAt({ path: '/position/x', message: '' })).toBe('position');
});

it('seedId() is a client id of Yjs, and another one for another diagram', () => {
  const one = seedId([{ id: 'a' }]);
  expect(one).toBe(seedId([{ id: 'a' }]));
  expect(one).not.toBe(seedId([{ id: 'b' }]));
  expect(one).toBe(one >>> 0);
});

describe('the colours', () => {
  const light = (color: string): number => {
    const parts = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255);
    const [red = 0, green = 0, blue = 0] = parts.map((part) =>
      part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrast = (one: string, other: string): number => {
    const [low = 0, high = 0] = [light(one), light(other)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  };

  it('can be told from a white and a dark canvas, and the name can be read on every one', () => {
    const palette = Array.from({ length: 8 }, (_, id) => colorOf(undefined, id));
    expect(new Set(palette).size).toBe(8);
    for (const color of palette) {
      expect(contrast(color, '#ffffff')).toBeGreaterThanOrEqual(3);
      expect(contrast(color, '#141414')).toBeGreaterThanOrEqual(3);
    }
    for (const color of [...palette, '#ffffff', '#000000', '#808080', '#ffff00', '#0000ff', '#ff0000', '#777777']) {
      expect(contrast(color, textOn(color) === '#000' ? '#000000' : '#ffffff')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('takes nothing but a plain colour from somebody else', () => {
    expect(colorOf('#AbCdEf', 1)).toBe('#AbCdEf');
    for (const color of ['red', '#fff', '#abcdef;background:url(//x)', 'url(//x)', 5, null]) {
      expect(colorOf(color, 1)).toBe(colorOf(undefined, 1));
    }
  });
});
