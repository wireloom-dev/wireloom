import { signal } from '@angular/core';
import { listsOf } from './shown-ids';

describe('listsOf', () => {
  it('has another object when nothing of the list is left', () => {
    const ids = signal<readonly string[]>(['a', 'b']);
    const lists = listsOf(ids);
    const first = lists();
    expect(first).toHaveLength(1);
    ids.set(['b', 'c']);
    expect(lists()).toBe(first);
    ids.set(['d']);
    expect(lists()[0]).not.toBe(first[0]);
  });

  it('keeps the object of a list that was empty, because its view may hold elements of the server', () => {
    const ids = signal<readonly string[]>([]);
    const lists = listsOf(ids);
    const first = lists();
    ids.set(['a']);
    expect(lists()).toBe(first);
  });
});
