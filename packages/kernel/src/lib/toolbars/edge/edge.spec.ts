import { describe, expect, it } from 'vitest';

import { getEdgeToolbarTransform } from './index.js';

describe('getEdgeToolbarTransform', () => {
  it('centres the toolbar on the point by default, scaled against the zoom', () => {
    expect(getEdgeToolbarTransform(10, -20, 2)).toBe('translate(10px, -20px) scale(0.5) translate(-50%, -50%)');
  });

  it.each([
    ['left', 'top', '0%, 0%'],
    ['center', 'top', '-50%, 0%'],
    ['right', 'top', '-100%, 0%'],
    ['left', 'center', '0%, -50%'],
    ['center', 'center', '-50%, -50%'],
    ['right', 'center', '-100%, -50%'],
    ['left', 'bottom', '0%, -100%'],
    ['center', 'bottom', '-50%, -100%'],
    ['right', 'bottom', '-100%, -100%'],
  ] as const)('puts the side %s %s at the point', (alignX, alignY, shift) => {
    expect(getEdgeToolbarTransform(1, 2, 1, alignX, alignY)).toBe(`translate(1px, 2px) scale(1) translate(${shift})`);
  });
});
