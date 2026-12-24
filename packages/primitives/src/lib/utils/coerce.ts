import { booleanAttribute, isSignal, numberAttribute } from '@angular/core';
import type { BooleanInput, MaybeSignal, NumberInput } from '../types';

/**
 * The transform of a boolean option. `undefined` stays `undefined`, so a default from
 * `withDefaults()` is not hidden by an input nobody set.
 *
 * @param value - the value of the input
 */
export function toOptionalBoolean(value: BooleanInput): boolean | undefined {
  return value === undefined ? undefined : booleanAttribute(value);
}

/**
 * The transform of a number option. `undefined` and `null` mean "not set".
 *
 * @param value - the value of the input
 */
export function toOptionalNumber(value: NumberInput): number | undefined {
  return value === undefined || value === null ? undefined : numberAttribute(value);
}

/**
 * The value of something that may be a signal.
 *
 * @param value - a value or a signal of it
 */
export function readMaybeSignal<T>(value: MaybeSignal<T>): T {
  return isSignal(value) ? value() : value;
}
