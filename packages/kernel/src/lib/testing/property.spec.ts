import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { arbitraries, checkProperty } from './property.js';

describe('property helper', () => {
  it('runs a property over generated model values', async () => {
    const { position, dimensions, rect, viewport, nodes } = arbitraries;
    await checkProperty(
      fc.property(position, dimensions, rect, viewport, nodes, (p, d, r, v, list) => {
        expect([p.x, d.width, r.height, v.zoom].every(Number.isFinite)).toBe(true);
        expect(new Set(list.map((node) => node.id)).size).toBe(list.length);
      }),
    );
  });

  it('reports a property that does not hold', async () => {
    await expect(checkProperty(fc.property(fc.integer(), () => false))).rejects.toThrow();
  });
});
