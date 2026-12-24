import { computed, inject, signal, untracked, type Signal } from '@angular/core';
import { parseKeyCode, matchKeyCode, type KeyCode, type PressedKey } from '@wireloom/kernel';
import { FlowCommands, FlowDiagnostics, FlowOptions, InputPipeline, Keymap } from '../contracts';
import type { ActivationKey, KeyBinding, KeySample, Unregister } from '../types';
import { isTyping } from '../utils/is-typing';
import { injectBindingLevels } from './binding-levels';
import {
  activationKeys,
  chordKeys,
  latestOnly,
  resolveBindings,
  sameKeyCode,
  type ActiveChord,
  type BindingLevel,
  type RegisteredBinding,
} from './chords';
import { KeyPress, isSameKey, type KeyStroke } from './key-press';
import { injectIsMac } from '../utils/is-mac';
import { isForControl } from './platform';

declare const ngDevMode: unknown;

/**
 * Bindings from four places, the weakest first: the library, the key options, `withKeymap()` from
 * the outermost injector to the nearest, and `bind()`.
 */
export class DefaultKeymap extends Keymap {
  private readonly isMac = injectIsMac();
  private readonly commands = inject(FlowCommands);
  private readonly diagnostics = inject(FlowDiagnostics);
  private readonly keyScope = inject(FlowOptions).get('keyScope');
  private readonly noKeyClass = inject(FlowOptions).get('noKeyClass');

  private readonly options = {
    delete: inject(FlowOptions).get('deleteKeyCode'),
    selection: inject(FlowOptions).get('selectionKeyCode'),
    'multi-selection': inject(FlowOptions).get('multiSelectionKeyCode'),
    pan: inject(FlowOptions).get('panActivationKeyCode'),
    zoom: inject(FlowOptions).get('zoomActivationKeyCode'),
  };
  private readonly provided = injectBindingLevels();
  private readonly bound = signal<readonly RegisteredBinding[]>([]);
  private readonly resolved = computed(() =>
    resolveBindings(
      [this.provided.builtIn, this.optionBindings(), ...this.provided.added, { bindings: this.bound() }],
      this.isMac,
    ),
  );

  private readonly activation = new Map<ActivationKey, KeyPress>(
    activationKeys.map((name) => [
      name,
      new KeyPress(computed(() => this.resolved().activation[name], { equal: sameKeyCode })),
    ]),
  );
  /** The key codes `isPressed()` was asked for, as JSON. */
  private readonly asked = new Map<string, KeyPress>();
  /** The keys that are down, for the chords of commands. */
  private pressed: readonly PressedKey[] = [];

  override readonly bindings = computed(() => this.resolved().bindings);

  constructor() {
    super();
    const input = inject(InputPipeline);
    input.onKey((sample) => {
      if (sample) this.hear(sample);
      else this.forget();
    });
    input.onFocus((event) => {
      // The release of a key is not heard any more.
      if (!event && untracked(this.keyScope) === 'element') this.forget();
    });
    this.reportConflicts();
  }

  override isActive(key: ActivationKey): Signal<boolean> {
    return this.pressOf(key).held;
  }

  override isPressed(keyCode: KeyCode | null): Signal<boolean> {
    const name = JSON.stringify(keyCode);
    let press = this.asked.get(name);
    if (!press) {
      press = new KeyPress(signal(parseKeyCode(keyCode, this.isMac)));
      this.asked.set(name, press);
    }
    return press.held;
  }

  override bind(binding: KeyBinding): Unregister {
    // An object of its own, so that a registration only ends itself.
    const entry: RegisteredBinding = { ...binding };
    this.bound.update((bindings) => [...bindings, entry]);
    this.reportConflicts();
    return () => {
      this.bound.update((bindings) => bindings.filter((other) => other !== entry));
    };
  }

  /** Forgets the keys that are held. */
  forget(): void {
    this.pressed = [];
    for (const press of [...this.activation.values(), ...this.asked.values()]) press.reset();
  }

  private pressOf(key: ActivationKey): KeyPress {
    const press = this.activation.get(key);
    if (!press) throw new Error(`"${key}" is not an activation key.`);
    return press;
  }

  private optionBindings(): BindingLevel {
    const { delete: deletion, ...activation } = this.options;
    const bindings: RegisteredBinding[] = [];
    const add = (keyCode: KeyCode | null, binding: Omit<RegisteredBinding, 'keyCode'>): void => {
      if (keyCode !== null) bindings.push({ keyCode, ...binding });
    };
    add(deletion(), { command: 'selection.delete', actInsideInputWithModifier: false, once: true });
    for (const name of activationKeys) add(activation[name](), { command: name });
    return { bindings };
  }

  private hear(sample: KeySample): void {
    const { shift, control, alt, meta } = sample.modifiers;
    const stroke: KeyStroke = {
      key: sample.key,
      code: sample.code,
      down: sample.down,
      inInput: sample.inInput,
      modified: shift || control || alt || meta,
    };
    for (const press of this.activation.values()) {
      if (press.hear(stroke)) preventDefault(sample, stroke);
    }
    // Asking is no reason to take a key from the browser.
    for (const press of this.asked.values()) press.hear(stroke);
    this.pressed = this.pressed.filter((key) => !isSameKey(key, stroke));
    if (stroke.down) this.press(sample, stroke);
    // While Meta is held, macOS does not tell when another key comes up.
    else if (stroke.key === 'Meta') this.pressed = [];
  }

  private press(sample: KeySample, stroke: KeyStroke): void {
    if (stroke.inInput && !stroke.modified) return;
    this.pressed = [...this.pressed, { key: stroke.key, code: stroke.code }];
    if (this.isKept(sample)) return;

    const keys = chordKeys(this.pressed, stroke, sample.modifiers);
    const { commands } = untracked(this.resolved);
    const matches = (pressed: readonly PressedKey[]) => (chord: ActiveChord) =>
      matchKeyCode([chord.keys], pressed, true) && this.holds(chord, sample);
    const chord =
      commands.find(matches(keys)) ??
      // `Mod+z` and then `Mod+a` on macOS: the release of `z` was never told.
      (sample.modifiers.meta ? commands.find(matches(latestOnly(keys, stroke))) : undefined);
    if (chord) this.run(chord, sample, stroke);
  }

  /** Whether the key belongs to an area that keeps its keys, of this flow or of another one on the page. */
  private isKept({ inInput, target, event }: KeySample): boolean {
    if (target?.boundaries.has('nokey')) return true;
    // From the outside in, the first element is the page and not the text field: only areas are left.
    return inInput && isTyping(event.composedPath().reverse(), untracked(this.noKeyClass));
  }

  private holds({ binding }: ActiveChord, sample: KeySample): boolean {
    if (sample.inInput && binding.actInsideInputWithModifier === false) return false;
    return binding.when?.(sample) ?? true;
  }

  private run({ binding }: ActiveChord, sample: KeySample, stroke: KeyStroke): void {
    const { command, input, inputFor, once } = binding;
    // The key that deleted the selection must not go back a page when it is held.
    const spent = once === true && sample.repeat;
    if (spent || untracked(this.commands.canExecute(command))) preventDefault(sample, stroke);
    if (spent) return;
    // It reports a command that does not exist, and leaves one alone that cannot run now.
    void this.commands.execute(command, inputFor ? inputFor(sample) : input);
  }

  private reportConflicts(): void {
    if (!ngDevMode) return;
    for (const { chord, winner, loser } of untracked(this.resolved).conflicts) {
      this.diagnostics.report(
        'key-conflict',
        `"${chord}" is bound to "${winner}" and to "${loser}" at the same level, and runs "${winner}". Remove one of the bindings.`,
      );
    }
  }
}

/** Keeps the browser from using a key, unless a button or a link with the focus needs it. */
function preventDefault(sample: KeySample, { modified }: KeyStroke): void {
  if (modified || !isForControl(sample.event)) sample.preventDefault();
}
