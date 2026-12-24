/** A key chord as a menu shows it and as `aria-keyshortcuts` writes it. */
export interface Shortcut {
  readonly label: string;
  readonly aria: string;
}

const macSymbols: Readonly<Record<string, string>> = { Meta: '⌘', Shift: '⇧', Alt: '⌥', Control: '⌃' };

/**
 * Writes a chord such as `Mod+a` for a platform.
 *
 * @param chord - a key or a chord, as a binding writes it
 * @param mac - whether `Mod` is the command key
 */
export function formatShortcut(chord: string, mac: boolean): Shortcut {
  // `+` splits the keys, and may be the last key itself.
  const keys = chord.split(/\+(?!$)/).map((key) => {
    if (key === 'Mod') return mac ? 'Meta' : 'Control';
    if (key === ' ') return 'Space';
    return key.length === 1 ? key.toUpperCase() : key;
  });
  const label = mac
    ? keys.map((key) => macSymbols[key] ?? key).join('')
    : keys.map((key) => (key === 'Control' ? 'Ctrl' : key)).join('+');
  return { label, aria: keys.join('+') };
}
