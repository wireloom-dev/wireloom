import type { KeyBinding } from '../types';
import { resolveBindings, type BindingLevel, type RegisteredBinding } from './chords';

const level = (...bindings: [RegisteredBinding['keyCode'], string | null, Partial<KeyBinding>?][]): BindingLevel => ({
  bindings: bindings.map(([keyCode, command, more]) => ({ keyCode, command, ...more })),
});
const chordsOf = (levels: readonly BindingLevel[], isMac = false) =>
  resolveBindings(levels, isMac).commands.map(({ keys, binding }) => `${keys.join('+')} ${binding.command}`);

describe('resolveBindings', () => {
  it('gives a chord to the strongest level, and keeps the others', () => {
    const levels = [level(['a', 'app.one'], ['b', 'app.two']), level(['a', 'app.three'])];
    expect(chordsOf(levels)).toEqual(['a app.three', 'b app.two']);
    expect(resolveBindings(levels, false).conflicts).toEqual([]);
  });

  it('knows a chord however it is written', () => {
    const levels = [level(['Shift+Mod+Z', 'app.one'], ['a', 'app.two']), level(['Control+Shift+z', 'app.three'])];
    expect(chordsOf(levels)).toEqual(['Control+Shift+z app.three', 'a app.two']);
    expect(chordsOf(levels, true)).toHaveLength(3);
    // Without a modifier `A` is another key than `a`.
    expect(chordsOf([level(['a', 'app.one']), level(['A', 'app.two'])])).toHaveLength(2);
  });

  it('takes one of several alternatives away', () => {
    const { bindings, commands } = resolveBindings(
      [level([['Backspace', 'Delete', 'x'], 'selection.delete']), level(['Delete', null])],
      false,
    );
    expect(bindings).toEqual([{ keyCode: ['Backspace', 'x'], command: 'selection.delete' }]);
    expect(commands).toHaveLength(2);
  });

  it('takes the last word of a level, and says when two commands want a chord', () => {
    const { bindings, commands, conflicts } = resolveBindings(
      [level(['a', 'app.one'], ['a', 'app.two'], ['b', 'app.one'], ['b', 'app.one'], ['c', 'app.one'], ['c', null])],
      false,
    );
    expect(commands.map(({ binding }) => binding.command)).toEqual(['app.two', 'app.one']);
    expect(conflicts).toEqual([{ chord: 'a', winner: 'app.two', loser: 'app.one' }]);
    expect(bindings.map(({ keyCode }) => keyCode)).toEqual(['a', 'b']);
  });

  it('starts again behind a null of the same level', () => {
    expect(chordsOf([level(['a', 'app.one']), level(['a', null], ['a', 'app.two'])])).toEqual(['a app.two']);
  });

  it('asks the bindings with a condition first, and leaves the chord to the others', () => {
    const when = () => false;
    const levels = [level(['a', 'app.weak']), level(['a', 'app.first', { when }], ['a', 'app.second', { when }])];
    expect(chordsOf(levels)).toEqual(['a app.second', 'a app.first', 'a app.weak']);
    expect(chordsOf([level(['a', 'app.one', { when }], ['a', 'app.two'])])).toEqual(['a app.one', 'a app.two']);
  });

  it('lets one key be several activation keys, until a stronger level has it', () => {
    const options = level(['Mod', 'multi-selection'], ['Mod', 'zoom'], ['Mod', 'app.one']);
    const own = resolveBindings([options], false);
    expect(own.activation).toEqual({ selection: [], 'multi-selection': [['Control']], pan: [], zoom: [['Control']] });
    expect(own.commands).toHaveLength(1);
    const taken = resolveBindings([options, level(['Control', 'pan'])], false);
    expect(taken.activation).toEqual({ selection: [], 'multi-selection': [], pan: [['Control']], zoom: [] });
    expect(taken.commands).toEqual([]);
  });
});
