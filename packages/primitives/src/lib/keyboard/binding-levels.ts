import { inject } from '@angular/core';
import { FLOW_KEY_BINDINGS } from '../tokens';
import type { KeyBinding, KeyBindings } from '../types';
import type { BindingLevel, RegisteredBinding } from './chords';

const isList = (value: KeyBindings | readonly KeyBinding[]): value is readonly KeyBinding[] => Array.isArray(value);

const toBindings = (value: KeyBindings | readonly KeyBinding[]): readonly RegisteredBinding[] =>
  isList(value) ? value : Object.entries(value).map(([keyCode, command]) => ({ keyCode, command }));

/**
 * The bindings of the providers: the ones of the library, and one level per injector, the outermost
 * first. `injectExtensions()` does not say which came from the same injector, and a chord may have
 * two commands only at different ones.
 */
export function injectBindingLevels(): { readonly builtIn: BindingLevel; readonly added: readonly BindingLevel[] } {
  const builtIn: RegisteredBinding[] = [];
  const added: BindingLevel[] = [];
  let level = inject(FLOW_KEY_BINDINGS, { optional: true });
  while (level) {
    const own: RegisteredBinding[] = [];
    let outer: typeof level | null = null;
    for (const entry of level) {
      if ('outer' in entry) outer = entry.outer;
      else (entry.builtIn ? builtIn : own).push(...toBindings(entry.value));
    }
    if (own.length > 0) added.unshift({ bindings: own });
    level = outer;
  }
  return { builtIn: { bindings: builtIn }, added };
}
