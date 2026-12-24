import { BackgroundVariant } from '@wireloom/kernel';
import { linePath, patternGeometry, patternOrigin, patternTranslation, type PatternSettings } from './pattern-geometry';

const defaults: PatternSettings = {
  variant: BackgroundVariant.Dots,
  gap: 20,
  size: undefined,
  offset: 0,
  zoom: 1,
};
const of = (settings: Partial<PatternSettings> = {}) => patternGeometry({ ...defaults, ...settings });

describe('the geometry of a background pattern', () => {
  it('has the cell, the mark and the shift of upstream by default', () => {
    expect(of()).toEqual({ cell: [20, 20], mark: 1, dimensions: [20, 20], shift: [10, 10] });
  });

  it('shifts by the offset and half a cell', () => {
    expect(of({ gap: 100, offset: 2 }).shift).toEqual([52, 52]);
  });

  it('takes a pair for the gap and the offset', () => {
    expect(of({ gap: [100, 50], offset: [1, 2] })).toMatchObject({ cell: [100, 50], shift: [51, 27] });
  });

  it('scales with the zoom', () => {
    expect(of({ offset: 4, size: 3, zoom: 0.5 })).toEqual({
      cell: [10, 10],
      mark: 1.5,
      dimensions: [10, 10],
      shift: [7, 7],
    });
  });

  it('centres a cross by its own box, 6 wide by default', () => {
    const cross = of({ variant: BackgroundVariant.Cross, offset: 1, zoom: 2 });
    expect(cross).toEqual({ cell: [40, 40], mark: 12, dimensions: [12, 12], shift: [8, 8] });
  });

  it('has lines of size 1, and takes 0 for no size', () => {
    expect(of({ variant: BackgroundVariant.Lines }).mark).toBe(1);
    expect(of({ variant: BackgroundVariant.Cross, size: 0 }).mark).toBe(6);
  });

  it('never has a cell without a size', () => {
    expect(of({ gap: [0, 0] }).cell).toEqual([1, 1]);
  });

  it('starts at the rest of the pan by the cell', () => {
    expect(patternOrigin({ x: 45, y: -45 }, [20, 40])).toEqual([5, -5]);
  });

  it('writes the translation, also for a shift below zero', () => {
    expect(patternTranslation([10, 52])).toBe('translate(-10,-52)');
    expect(patternTranslation([-5, 0])).toBe('translate(5,0)');
  });

  it('draws two lines through the middle of a box', () => {
    expect(linePath([10, 20])).toBe('M5 0 V20 M0 10 H10');
  });
});
