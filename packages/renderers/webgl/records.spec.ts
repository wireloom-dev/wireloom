import { Records } from './records';

it('keeps the numbers and the style of each record', () => {
  const records = new Records(3);
  records.resize(2);
  records.write(1, 7, [1.5, 2]);
  expect(records.count).toBe(2);
  expect([...records.numbers.slice(3, 5)]).toEqual([1.5, 2]);
  expect([...new Uint32Array(records.numbers.buffer)].slice(-1)).toEqual([7]);
});

it('joins what is close in one upload, and forgets it after that', () => {
  const records = new Records(2);
  records.resize(1000);
  for (const record of [5, 4, 5, 60, 500, 499, 501]) records.write(record, 1, [0]);
  // The one before the start of a range begins another, which only sends a record twice.
  expect(records.take()).toEqual([
    [5, 6],
    [4, 61],
    [500, 501],
    [499, 502],
  ]);
  expect(records.take()).toEqual([]);
  records.write(1, 1, [0]);
  records.resize(3);
  expect(records.take()).toEqual([]);
});
