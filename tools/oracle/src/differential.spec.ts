import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decode, difference, encode, toSource } from './compare';
import { verifyDifferential } from './differential';

const integer = fc.integer({ min: 0, max: 1000 });
const double = (value: number): number => value * 2;
const never = (): never => {
  throw new Error('theirs must not be called');
};

describe('difference', () => {
  it('accepts numbers within the tolerance, also inside strings', () => {
    expect(difference({ a: [1.0000001] }, { a: [1] }, 1e-6)).toBeNull();
    expect(difference('M0,0 L1.0000001,-2e-7', 'M0,0 L1,0', 1e-6)).toBeNull();
    expect(difference('M0,0', 'L0,0', 1e-6)).toBe('$: ours "M0,0", theirs "L0,0"');
    expect(difference({ a: 1.1 }, { a: 1 }, 0.01)).toBe('$.a: ours 1.1, theirs 1');
  });

  it('treats NaN, -0 and undefined properties as JSON recording needs', () => {
    expect(difference([Number.NaN, -0, { a: undefined }], [Number.NaN, 0, {}])).toBeNull();
    expect(difference(undefined, null)).not.toBeNull();
    expect(difference([1], [1, 2])).toBe('$: ours has 1 items, theirs 2');
  });

  it('compares maps and sets, their order included', () => {
    expect(difference(new Map([['a', 1]]), new Map([['a', 1]]))).toBeNull();
    expect(difference(new Set([1, 2]), new Set([2, 1]))).not.toBeNull();
    expect(difference(new Map(), {})).not.toBeNull();
  });

  it('round-trips through the recording format', () => {
    const value = { n: [Number.NaN, -0, Number.NEGATIVE_INFINITY, undefined], m: new Map([['a', new Set([1])]]) };
    const back = decode(JSON.parse(JSON.stringify(encode(value))));
    expect(toSource(back)).toBe(toSource(value));
    expect(() => encode(() => 0)).toThrow('Not plain data');
  });
});

describe('verifyDifferential, live', () => {
  const live = { mode: 'live' as const };

  it('passes when both agree, and gives each side its own copy of the input', async () => {
    const mutate = (list: number[]): number[] => list.sort((a, b) => a - b);
    await verifyDifferential('sort', fc.array(integer), mutate, mutate, live);
  });

  it('shrinks a failing input and prints it as a fixture', async () => {
    const wrong = (value: number): number => (value >= 10 ? 0 : value * 2);
    await expect(verifyDifferential('shrink', integer, wrong, double, live)).rejects.toThrow(
      /failed at \$: ours 0, theirs 20\n.*seed -?\d+, shrunk \d+ times[\s\S]*examples: \[10\],/,
    );
  });

  it('tries the fixtures given as examples first', async () => {
    const wrong = (value: number): number => (value === 123_456 ? 0 : value * 2);
    await expect(
      verifyDifferential('examples', integer, wrong, double, { ...live, examples: [123_456] }),
    ).rejects.toThrow('examples: [123456],');
  });

  it('applies the tolerance of the test', async () => {
    const near = (value: number): number => value * 2 + 1e-9;
    await verifyDifferential('near', integer, near, double, { ...live, tolerance: 1e-8 });
    await expect(verifyDifferential('far', integer, near, double, live)).rejects.toThrow('differential "far"');
  });

  it('wants both sides to throw or neither', async () => {
    const odd = (value: number): number => {
      if (value % 2 === 1) throw new Error('odd');
      return value;
    };
    await verifyDifferential('both throw', integer, odd, odd, live);
    await expect(verifyDifferential('one throws', integer, odd, (value) => value, live)).rejects.toThrow('ours threw');
    await expect(verifyDifferential('other throws', integer, (value) => value, odd, live)).rejects.toThrow(
      'theirs threw',
    );
    await expect(verifyDifferential('nothing', integer, never, never, live)).rejects.toThrow('nothing was compared');
  });

  it('compares with what a recorded deviation expects', async () => {
    const capped = (value: number): number => Math.min(value * 2, 100);
    const deviation = {
      adr: 'ADR-0000',
      reason: 'capped at 100',
      expect: (_input: number, theirs: unknown): unknown => Math.min(theirs as number, 100),
    };
    await verifyDifferential('capped', integer, capped, double, { ...live, deviation });
    await expect(
      verifyDifferential('no adr', integer, capped, double, { ...live, deviation: { ...deviation, adr: 'later' } }),
    ).rejects.toThrow('names its ADR');
  });
});

describe('verifyDifferential, golden', () => {
  let goldenDir = '';
  const bytes = (): string[] => readdirSync(goldenDir).map((file) => readFileSync(join(goldenDir, file), 'utf8'));
  const tuple = fc.tuple(fc.double(), integer);
  const sum = ([a, b]: [number, number]): unknown => ({ total: a + b, seen: new Set([a]) });
  const record = async (): Promise<void> => {
    vi.stubEnv('ORACLE_MODE', 'record');
    await verifyDifferential('test.sum', tuple, sum, sum, { goldenDir });
    vi.unstubAllEnvs();
  };

  beforeEach(() => {
    goldenDir = mkdtempSync(join(tmpdir(), 'wl-oracle-'));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(goldenDir, { recursive: true, force: true });
  });

  it('records identical bytes twice', async () => {
    await record();
    const first = bytes();
    await record();
    expect(first).toHaveLength(1);
    expect(bytes()).toEqual(first);
  });

  it('compares with the recording and never calls upstream', async () => {
    await record();
    vi.stubEnv('ORACLE_MODE', 'golden');
    await verifyDifferential('test.sum', tuple, sum, never, { goldenDir });
    await expect(verifyDifferential('test.sum', tuple, () => 0, never, { goldenDir })).rejects.toThrow(
      /recorded cases differ[\s\S]*examples: \[\[/,
    );
  });

  it('refuses a missing or stale recording', async () => {
    const golden = { goldenDir, mode: 'golden' as const };
    await expect(verifyDifferential('test.sum', tuple, sum, never, golden)).rejects.toThrow('no recording');
    await record();
    await expect(verifyDifferential('test.sum', tuple, sum, never, { ...golden, runs: 7 })).rejects.toThrow('stale');
  });

  it('refuses an unknown mode', async () => {
    vi.stubEnv('ORACLE_MODE', 'gold');
    await expect(verifyDifferential('test.sum', tuple, sum, sum, { goldenDir })).rejects.toThrow('ORACLE_MODE');
  });
});
