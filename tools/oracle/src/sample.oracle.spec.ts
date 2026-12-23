/**
 * The sample every kernel work package copies. `ours` is a stand-in written here until WP-020
 * ports `clamp` and `getBoundsOfRects` into the kernel. Each comparison runs live and golden.
 */
import * as fc from 'fast-check';
import { describe } from 'vitest';
import { arbitraries, differential, geometry, type OracleMode } from './index';

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

function getBoundsOfRects(a: Area, b: Area): Area {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

const anyNumber = fc.double();

function comparisons(mode?: OracleMode): void {
  const options = mode ? { mode } : {};
  differential(
    'geometry.clamp',
    fc.record({ value: anyNumber, min: anyNumber, max: anyNumber }),
    ({ value, min, max }) => clamp(value, min, max),
    ({ value, min, max }) => geometry.clamp(value, min, max),
    options,
  );
  differential(
    'geometry.getBoundsOfRects',
    fc.record({ a: arbitraries.rect(), b: arbitraries.rect() }),
    ({ a, b }) => getBoundsOfRects(a, b),
    ({ a, b }) => geometry.getBoundsOfRects(a, b),
    options,
  );
}

describe('live (or the mode of ORACLE_MODE)', () => {
  comparisons();
});

// The same two names, so both modes answer to one recording each.
describe('golden', () => {
  comparisons('golden');
});
