// Adapted from xyflow, packages/react/src/hooks/useKeyPress.ts (`getKeyCodes`, `isMatchingKey` and
// `getKeyOrCode`), pinned at 510a0c407862.
import type { KeyCode } from '../model/index.js';

/** A key code taken apart: the alternatives, each the keys that must be held together. */
export type ParsedKeyCode = readonly (readonly string[])[];

/** A pressed key, by the two names a key event gives it. */
export type PressedKey = Readonly<{ key: string; code: string }>;

const modifierName = /^(Shift|Control|Alt|Meta)(Left|Right)?$/;

/** `+` separates the keys, so the key `+` is what is between two of them: `Shift++`. */
function split(chord: string): string[] {
  return chord === '+' ? [chord] : chord.replaceAll('+', '\n').replace('\n\n', '\n+').split('\n');
}

/**
 * Takes a key code apart. `null` has no alternative and never matches. `Mod` stands for the
 * platform's command key: Meta on macOS and Control elsewhere.
 */
export const parseKeyCode = (keyCode: KeyCode | null, isMac: boolean): ParsedKeyCode => {
  if (keyCode === null) return [];
  const chords = typeof keyCode === 'string' ? [keyCode] : keyCode;
  return chords.map((chord) => split(chord).map((key) => (key === 'Mod' ? (isMac ? 'Meta' : 'Control') : key)));
};

/**
 * Whether the pressed keys match one alternative.
 *
 * A pressed key counts by its `code` when the key code names that code anywhere, else by its `key`.
 * Beside a modifier the case of a letter does not matter, because Shift and Caps Lock change it:
 * `Shift+z` is what gives the key `Z`.
 *
 * @param exact - Whether no other key may be held, as upstream requires for a key down.
 */
export const matchKeyCode = (parsed: ParsedKeyCode, pressed: readonly PressedKey[], exact: boolean): boolean => {
  const named = new Set(parsed.flat());
  const held = new Set(pressed.map(({ key, code }) => (named.has(code) ? code : key)));
  return parsed.some((keys) => {
    if (exact && keys.length !== held.size) return false;
    const anyCase = keys.some((key) => modifierName.test(key));
    return keys.every(
      (key) =>
        held.has(key) || (anyCase && key.length === 1 && (held.has(key.toLowerCase()) || held.has(key.toUpperCase()))),
    );
  });
};
