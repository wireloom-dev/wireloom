import { parseKeyCode, type ModifierKeys, type ParsedKeyCode, type PressedKey } from '@wireloom/kernel';
import type { ActivationKey, KeyBinding } from '../types';

declare const ngDevMode: unknown;

/** The names of the activation keys. In a binding they stand where the id of a command does. */
export const activationKeys: readonly ActivationKey[] = ['selection', 'multi-selection', 'pan', 'zoom'];

/** Bindings that were registered together, for example by one injector. */
export interface BindingLevel {
  /** The bindings, `null` for a chord that has none from here on. The last one of a chord wins. */
  readonly bindings: readonly RegisteredBinding[];
}

/** A binding as it was registered. */
export type RegisteredBinding = Omit<KeyBinding, 'command'> & {
  /** The command, an activation key, or `null` to remove what the levels below have. */
  readonly command: string | null;
  /** Whether the command runs once per press, however long the key is held. */
  readonly once?: boolean;
};

/** One chord of a binding that is in force. */
export interface ActiveChord {
  /** The keys that have to be held together. */
  readonly keys: ParsedKeyCode[number];
  readonly binding: RegisteredBinding & { readonly command: string };
}

/** Two commands for one chord at one level. */
export interface ChordConflict {
  readonly chord: string;
  /** The command that runs. */
  readonly winner: string;
  readonly loser: string;
}

/** What the levels come to. */
export interface ResolvedBindings {
  /** The chords that run commands, in the order they are asked. */
  readonly commands: readonly ActiveChord[];
  /** The key code of each activation key. */
  readonly activation: Readonly<Record<ActivationKey, ParsedKeyCode>>;
  /** Every binding with the chords it has left, in the order of registration. */
  readonly bindings: readonly KeyBinding[];
  /** Only in development, where they are reported. */
  readonly conflicts: readonly ChordConflict[];
}

/** Whether two parsed key codes are the same. */
export const sameKeyCode = (one: ParsedKeyCode, other: ParsedKeyCode): boolean =>
  one === other || JSON.stringify(one) === JSON.stringify(other);

export const modifiers: Readonly<Record<string, keyof ModifierKeys>> = {
  Shift: 'shift',
  Control: 'control',
  Alt: 'alt',
  Meta: 'meta',
};
/** They are down for as long as they are switched on, on macOS. */
const locks: ReadonlySet<string> = new Set(['CapsLock', 'NumLock', 'ScrollLock']);

/** One name per chord, whatever the order of its keys and the case of a letter beside a modifier. */
function nameOf(keys: readonly string[]): string {
  const anyCase = keys.some((key) => /^(Shift|Control|Alt|Meta)(Left|Right)?$/.test(key));
  return keys
    .map((key) => (anyCase && key.length === 1 ? key.toLowerCase() : key))
    .sort()
    .join('\n');
}

const isActivation = (command: string): command is ActivationKey =>
  (activationKeys as readonly string[]).includes(command);

interface Candidate {
  readonly source: RegisteredBinding;
  /** The chord as written. */
  readonly written: string;
  readonly keys: ParsedKeyCode[number];
}

/**
 * Decides which binding a chord has. A level wins over the ones before it, chord by chord. Only a
 * binding with `when` lets the ones behind it have the chord when it does not hold.
 *
 * @param levels - the weakest first
 * @param isMac - what `Mod` stands for
 */
export function resolveBindings(levels: readonly BindingLevel[], isMac: boolean): ResolvedBindings {
  const commands: ActiveChord[] = [];
  const activation: Record<ActivationKey, (readonly string[])[]> = {
    selection: [],
    'multi-selection': [],
    pan: [],
    zoom: [],
  };
  const conflicts: ChordConflict[] = [];
  const left = new Map<RegisteredBinding, string[]>();
  /** The chords a stronger level has decided. */
  const decided = new Set<string>();

  for (const { bindings } of [...levels].reverse()) {
    const byChord = new Map<string, Candidate[]>();
    for (const source of bindings) {
      for (const written of typeof source.keyCode === 'string' ? [source.keyCode] : source.keyCode) {
        for (const keys of parseKeyCode(written, isMac)) {
          const chord = nameOf(keys);
          // `null` takes back what the same level has said before it.
          const before = source.command === null ? [] : (byChord.get(chord) ?? []);
          byChord.set(chord, [...before, { source, written, keys }]);
        }
      }
    }
    for (const [chord, candidates] of byChord) {
      if (decided.has(chord)) continue;
      const conditional: ActiveChord[] = [];
      let winner: ActiveChord | undefined;
      for (const { source, written, keys } of candidates.reverse()) {
        const { command } = source;
        if (command === null) {
          decided.add(chord);
          continue;
        }
        const active: ActiveChord = { keys, binding: { ...source, command } };
        if (isActivation(command)) {
          activation[command].push(keys);
          decided.add(chord);
        } else if (source.when) {
          conditional.push(active);
        } else if (!winner) {
          winner = active;
          decided.add(chord);
        } else {
          if (ngDevMode && winner.binding.command !== command) {
            conflicts.push({ chord: written, winner: winner.binding.command, loser: command });
          }
          continue;
        }
        left.set(source, [...(left.get(source) ?? []), written]);
      }
      commands.push(...conditional, ...(winner ? [winner] : []));
    }
  }

  const bindings = levels.flatMap((level) => level.bindings).flatMap((source) => publicBinding(source, left));
  return { commands, activation, bindings, conflicts };
}

/** A binding with the chords it still has, or nothing. */
function publicBinding(
  source: RegisteredBinding,
  left: ReadonlyMap<RegisteredBinding, readonly string[]>,
): KeyBinding[] {
  const { command } = source;
  const chords = left.get(source);
  if (command === null || !chords) return [];
  const all = typeof source.keyCode === 'string' ? [source.keyCode] : source.keyCode;
  const keyCode = all.length === chords.length ? source.keyCode : all.filter((chord) => chords.includes(chord));
  const binding: KeyBinding & { once?: boolean } = { ...source, keyCode, command };
  delete binding.once;
  return [binding];
}

/**
 * The keys that count for a chord of a command: the keys that are down, with the modifiers the event
 * itself reports. So a modifier whose release was not heard, for example behind a dialog of the
 * browser, does not stop every shortcut.
 *
 * @param pressed - the keys that are down, the new one included
 * @param stroke - the new one
 * @param flags - the modifiers of the event
 */
export function chordKeys(
  pressed: readonly PressedKey[],
  stroke: PressedKey,
  flags: ModifierKeys,
): readonly PressedKey[] {
  const isNew = ({ key, code }: PressedKey): boolean => key === stroke.key && code === stroke.code;
  const known = pressed.filter((entry) => {
    const flag = modifiers[entry.key];
    return isNew(entry) || (flag ? flags[flag] : !locks.has(entry.key));
  });
  const missing = Object.entries(modifiers).filter(([key, flag]) => flags[flag] && !known.some((k) => k.key === key));
  return [...known, ...missing.map(([key]) => ({ key, code: '' }))];
}

/** Without the keys that are neither the new one nor a modifier. */
export const latestOnly = (keys: readonly PressedKey[], stroke: PressedKey): readonly PressedKey[] =>
  keys.filter(({ key, code }) => key in modifiers || (key === stroke.key && code === stroke.code));
