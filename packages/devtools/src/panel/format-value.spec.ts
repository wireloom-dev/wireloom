import { formatValue } from './format-value';

describe('formatValue()', () => {
  it('writes plain data as people read it', () => {
    expect(
      formatValue({ id: 'a', position: { x: 1, y: -2.5 }, 'data-x': [true, null, undefined], none: [], empty: {} }),
    ).toBe(`{
  id: "a"
  position: {
    x: 1
    y: -2.5
  }
  "data-x": [
    true
    null
    undefined
  ]
  none: []
  empty: {}
}`);
    expect(formatValue(undefined)).toBe('undefined');
  });

  it('copes with a cycle, and shows an object that is there twice twice', () => {
    const shared = { x: 1 };
    const value: Record<string, unknown> = { one: shared, two: shared };
    value['self'] = value;
    expect(formatValue(value)).toBe('{\n  one: {\n    x: 1\n  }\n  two: {\n    x: 1\n  }\n  self: (circular)\n}');
  });

  it('runs no code of the application', () => {
    const run = vi.fn(() => 1);
    const value = {
      run,
      get computed() {
        return run();
      },
      big: 10n,
      symbol: Symbol('s'),
    };
    expect(formatValue(value)).toMatch(
      /^\{\n {2}run: ƒ .+\n {2}computed: \(getter\)\n {2}big: 10n\n {2}symbol: Symbol\(s\)\n\}$/,
    );
    expect(run).not.toHaveBeenCalled();
    expect(formatValue(() => 1)).toBe('ƒ anonymous');
  });

  it('names what is not plain, and reads maps, sets, dates and typed arrays', () => {
    class Task {
      readonly name = 'x';
    }
    expect(formatValue(new Task())).toBe('Task {\n  name: "x"\n}');
    expect(
      formatValue(
        new Map<unknown, unknown>([
          ['k', 1],
          [{}, 2],
        ]),
      ),
    ).toBe('Map {\n  "k": 1\n  object: 2\n}');
    expect(formatValue(new Set(['a']))).toBe('Set [\n  "a"\n]');
    expect(formatValue(new Uint8Array([7]))).toBe('Uint8Array [\n  7\n]');
    expect(formatValue(new Date(0))).toMatch(/^Date .*(1969|1970)/);
    expect(formatValue(Object.create(null))).toBe('{}');
  });

  it('shows the beginning of what is long, deep or wide', () => {
    expect(formatValue('x'.repeat(1_000_000))).toBe(`"${'x'.repeat(300)}"… (1000000 characters)`);
    expect(formatValue(Array.from({ length: 5000 }, (_, index) => index))).toMatch(/\n {2}49\n {2}… 4950 more\n\]$/);
    let deep: unknown = 'end';
    for (let level = 0; level < 50; level += 1) deep = { deep };
    expect(formatValue(deep)).toContain('…');
    expect(formatValue(deep)).not.toContain('end');
    const wide = Object.fromEntries(
      Array.from({ length: 50 }, (_, key) => [`k${String(key)}`, Array(50).fill({ a: 1 })]),
    );
    expect(formatValue(wide).split('\n').length).toBeLessThan(1000);
    expect(formatValue({ ['k'.repeat(500)]: 1 })).toContain('… (500 characters)');
  });

  it('survives an object that throws', () => {
    const hostile = new Proxy(
      {},
      {
        getPrototypeOf: () => {
          throw new Error('no');
        },
        ownKeys: () => {
          throw new Error('no');
        },
      },
    );
    expect(formatValue({ hostile, fine: 1 })).toBe('{\n  hostile: (cannot be read)\n  fine: 1\n}');
  });
});
