import type { KeyCode } from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-107');

/** A key code taken apart: the alternatives, each the keys that must be held together. */
export type ParsedKeyCode = readonly (readonly string[])[];

/** A pressed key, by the two names a key event gives it. */
export type PressedKey = Readonly<{ key: string; code: string }>;

/**
 * Takes a key code apart. `null` has no alternative and never matches. `Mod` stands for the
 * platform's command key: Meta on macOS and Control elsewhere.
 */
export const parseKeyCode: (keyCode: KeyCode | null, isMac: boolean) => ParsedKeyCode = todo;

/**
 * Whether the pressed keys match one alternative.
 *
 * @param exact - Whether no other key may be held, as upstream requires for a key down.
 */
export const matchKeyCode: (parsed: ParsedKeyCode, pressed: readonly PressedKey[], exact: boolean) => boolean = todo;
