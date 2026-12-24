import { easeBackOut, easeCubicIn, easeCubicOut, easeLinear, easeSineInOut } from './public-api';

describe('the easings', () => {
  it.each([
    ['easeLinear', easeLinear, 0.5],
    ['easeCubicIn', easeCubicIn, 0.125],
    ['easeCubicOut', easeCubicOut, 0.875],
    ['easeSineInOut', easeSineInOut, 0.5],
    ['easeBackOut', easeBackOut, 1.0876975],
  ])('%s starts at 0, ends at 1 and has its shape', (_name, ease, half) => {
    expect(ease(0)).toBeCloseTo(0, 10);
    expect(ease(1)).toBeCloseTo(1, 10);
    expect(ease(0.5)).toBeCloseTo(half, 6);
  });
});
