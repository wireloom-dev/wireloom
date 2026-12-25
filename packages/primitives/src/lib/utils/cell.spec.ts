import { computed } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { Cell } from './cell';

describe('Cell', () => {
  it('is followed by who reads it with get(), and not with peek()', () => {
    const cell = new Cell(1);
    let runs = 0;
    const following = computed(() => {
      runs += 1;
      return cell.get();
    });
    const looking = computed(() => cell.peek());
    expect([following(), looking()]).toEqual([1, 1]);
    cell.set(2);
    expect([following(), looking()]).toEqual([2, 1]);
    cell.set(2);
    following();
    expect(runs).toBe(2);
  });

  it('cannot be written in a computed, as any signal', () => {
    const cell = new Cell(1);
    expect(() =>
      computed(() => {
        cell.set(2);
        return 0;
      })(),
    ).toThrow();
    expect(cell.peek()).toBe(1);
  });
});
