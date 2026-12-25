import { STYLE_ROW } from './shaders';
import { StyleTable } from './style-table';

it('has one place for each style, and none is the first', () => {
  const table = new StyleTable();
  const describeRed = vi.fn(() => [1, 0, 0, 1, 2]);
  const red = table.placeOf('red', describeRed);
  const blue = table.placeOf('blue', () => [0, 0, 1, 1]);
  expect([red, blue]).toEqual([1, 3]);
  expect(table.placeOf('red', describeRed)).toBe(red);
  expect(describeRed).toHaveBeenCalledOnce();
  expect([...table.texels.slice(0, 16)]).toEqual([0, 0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 0, 0, 0, 1, 1]);
});

it('says when it has something new', () => {
  const table = new StyleTable();
  table.changed = false;
  table.placeOf('red', () => [1]);
  expect(table.changed).toBe(true);
  table.changed = false;
  table.placeOf('red', () => [1]);
  expect(table.changed).toBe(false);
  table.clear();
  expect([table.changed, table.size]).toEqual([true, 1]);
});

it('grows by whole rows, also for a style that is longer than one', () => {
  const table = new StyleTable();
  table.placeOf('first', () => [1, 2, 3, 4]);
  const long = Array.from({ length: STYLE_ROW * 4 * 3 }, (_, index) => index);
  const place = table.placeOf('long', () => long);
  expect(table.texels.length % (STYLE_ROW * 4)).toBe(0);
  expect([...table.texels.slice(place * 4, place * 4 + long.length)]).toEqual(long);
  expect([...table.texels.slice(4, 8)]).toEqual([1, 2, 3, 4]);
});
