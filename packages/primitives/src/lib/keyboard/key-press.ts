// Adapted from xyflow, packages/react/src/hooks/useKeyPress.ts, pinned at 510a0c407862.
import { computed, linkedSignal, untracked, type Signal } from '@angular/core';
import { matchKeyCode, type ParsedKeyCode, type PressedKey } from '@wireloom/kernel';
import { modifiers } from './chords';

/** What a press or a release tells about the keys. */
export interface KeyStroke extends PressedKey {
  /** Whether the key went down. */
  readonly down: boolean;
  /** Whether a modifier key is held, by the flags of the event. */
  readonly modified: boolean;
  /** Whether the focus is in a text field or behind the boundary `nokey`. */
  readonly inInput: boolean;
}

interface KeyPressState {
  /** The keys that are down, without the ones typed in a text field. */
  readonly pressed: readonly PressedKey[];
  readonly held: boolean;
}

const idle: KeyPressState = { pressed: [], held: false };

/** Whether two names mean the same key, to one key code and to the keyboard. */
export function isSameKey(one: PressedKey, other: PressedKey, named: readonly string[] = []): boolean {
  const name = ({ key, code }: PressedKey): string => (named.includes(code) ? code : key);
  // The key of a letter changes with Shift, so the release may have another one than the press.
  return name(one) === name(other) || (one.code !== '' && one.code === other.code);
}

/**
 * Whether a key code is held, by the rules of upstream's `useKeyPress`. It has a memory of its own
 * for each key code, as the hook has: a release that ends a match forgets every key but the modifiers.
 */
export class KeyPress {
  private readonly state: ReturnType<typeof linkedSignal<ParsedKeyCode, KeyPressState>>;
  /** Whether the key code is held. */
  readonly held: Signal<boolean>;

  /**
   * @param keyCode - the key code; when it changes, no key is held until the next press
   * @param actInsideInputWithModifier - whether a chord with a modifier counts in a text field
   */
  constructor(
    private readonly keyCode: Signal<ParsedKeyCode>,
    private readonly actInsideInputWithModifier = true,
  ) {
    this.state = linkedSignal<ParsedKeyCode, KeyPressState>({ source: keyCode, computation: () => idle });
    this.held = computed(() => this.state().held);
  }

  /**
   * Takes a press or a release.
   *
   * @returns whether the press completed the key code, so the browser should leave it alone
   */
  hear(stroke: KeyStroke): boolean {
    return untracked(() => {
      const parsed = this.keyCode();
      if (parsed.length === 0) return false;
      const { pressed, held } = this.state();
      const others = pressed.filter((key) => !isSameKey(key, stroke, parsed.flat()));

      if (!stroke.down) {
        const ends = parsed.some(
          (keys) => matchKeyCode([keys], pressed, false) && !matchKeyCode([keys], others, false),
        );
        // While Meta is held, macOS does not tell when another key comes up.
        const left = ends || stroke.key === 'Meta' ? others.filter(({ key }) => key in modifiers) : others;
        this.state.set({ pressed: left, held: left === others ? held : matchKeyCode(parsed, left, true) });
        return false;
      }
      if (stroke.inInput && !(stroke.modified && this.actInsideInputWithModifier)) return false;
      const now = [...others, { key: stroke.key, code: stroke.code }];
      const complete = matchKeyCode(parsed, now, true);
      this.state.set({ pressed: now, held: held || complete });
      return complete;
    });
  }

  /** Forgets every key. */
  reset(): void {
    this.state.set(idle);
  }
}
