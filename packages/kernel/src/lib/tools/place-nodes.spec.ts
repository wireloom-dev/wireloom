import { describe, expect, it } from 'vitest';
import { placeNodes } from './index.js';

const size = (width: number, height: number) => ({ width, height });

describe('placeNodes', () => {
  it('begins at 0, 0 and goes to the right', () => {
    expect(placeNodes([size(100, 50), size(60, 50)], [], [0, 0])).toEqual([
      { x: 0, y: 0 },
      { x: 140, y: 0 },
    ]);
    expect(placeNodes([], [], [0, 0])).toEqual([]);
  });

  it('is below everything that is there, from its left side', () => {
    const others = [
      { position: { x: -50, y: 10 }, ...size(100, 100) },
      { position: { x: 200, y: 0 }, ...size(100, 300) },
    ];
    expect(placeNodes([size(100, 50)], others, [0, 0])).toEqual([{ x: -50, y: 340 }]);
  });

  it('starts a row when one is full, below its highest node', () => {
    const wide = placeNodes([size(600, 50), size(300, 90), size(300, 50)], [], [0, 0]);
    expect(wide).toEqual([
      { x: 0, y: 0 },
      { x: 640, y: 0 },
      { x: 0, y: 130 },
    ]);
  });

  it('leaves room for a node nobody has measured, and follows the origin', () => {
    expect(placeNodes([{}, { origin: [0, 0] }], [], [0.5, 0.5])).toEqual([
      { x: 100, y: 50 },
      { x: 240, y: 0 },
    ]);
  });
});
