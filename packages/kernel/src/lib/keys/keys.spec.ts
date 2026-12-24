// No differential test: upstream keeps these functions private inside a React hook. The hook itself was
// run with the table of packages/primitives/src/lib/keyboard/inject-key-press.spec.ts.
import { describe, expect, it } from 'vitest';
import { matchKeyCode, parseKeyCode, type PressedKey } from './index.js';

const pressed = (...names: string[]): PressedKey[] =>
  names.map((name) => {
    const [key = '', code = key] = name.split('/');
    return { key, code };
  });

describe('parseKeyCode', () => {
  it.each([
    ['a', [['a']]],
    ['a+d', [['a', 'd']]],
    [
      ['a', 'd+s'],
      [['a'], ['d', 's']],
    ],
    ['Shift++', [['Shift', '+']]],
    ['+', [['+']]],
    [[], []],
    [null, []],
  ])('%j is %j', (keyCode, parsed) => {
    expect(parseKeyCode(keyCode, false)).toEqual(parsed);
  });

  it('knows the command key of the platform', () => {
    expect(parseKeyCode('Mod+Shift+z', true)).toEqual([['Meta', 'Shift', 'z']]);
    expect(parseKeyCode('Mod+Shift+z', false)).toEqual([['Control', 'Shift', 'z']]);
  });
});

describe('matchKeyCode', () => {
  it.each<[string, string | string[] | null, PressedKey[], boolean, boolean]>([
    ['a key', 'a', pressed('a/KeyA'), true, true],
    ['another key', 'a', pressed('b/KeyB'), false, false],
    ['nothing', 'a', [], false, false],
    ['no key code', null, pressed('a/KeyA'), false, false],
    ['a code', 'KeyA', pressed('a/KeyA'), true, true],
    ['a code of the space bar', 'Space', pressed(' /Space'), true, true],
    ['one side of a modifier', 'ShiftLeft', pressed('Shift/ShiftLeft'), true, true],
    ['the other side of a modifier', 'ShiftLeft', pressed('Shift/ShiftRight'), false, false],
    ['both sides of a modifier', 'Shift', pressed('Shift/ShiftLeft', 'Shift/ShiftRight'), true, true],
    ['one key too many', 'a', pressed('a/KeyA', 'b/KeyB'), false, true],
    ['one key too few', 'a+b', pressed('a/KeyA'), false, false],
    ['a combination in another order', 'a+b', pressed('b/KeyB', 'a/KeyA'), true, true],
    ['an alternative', ['x', 'a+b'], pressed('a/KeyA', 'b/KeyB'), true, true],
    ['the plus key', 'Control++', pressed('Control/ControlLeft', '+/BracketRight'), true, true],
    ['another case', 'a', pressed('A/KeyA'), false, false],
    ['another case beside a modifier', 'Shift+a', pressed('Shift/ShiftLeft', 'A/KeyA'), true, true],
    ['a capital as upstream writes it', 'Shift+A', pressed('Shift/ShiftLeft', 'A/KeyA'), true, true],
    ['the key it was before the modifier', 'Shift+A', pressed('a/KeyA', 'Shift/ShiftLeft'), true, true],
  ])('%s: %j', (_, keyCode, keys, exact, contained) => {
    const parsed = parseKeyCode(keyCode, false);
    expect(matchKeyCode(parsed, keys, true)).toBe(exact);
    expect(matchKeyCode(parsed, keys, false)).toBe(contained);
  });
});
