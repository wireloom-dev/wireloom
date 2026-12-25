import { booleanAttribute, numberAttribute } from '@angular/core';
import { defaults } from '@wireloom/kernel';

// A custom edge passes on what it got, and that is `undefined` for a field the edge does not have.
// The inputs of the building blocks then have their default, as upstream.

/** `true` when nothing is given. */
export const trueByDefault = (value: unknown): boolean => value === undefined || booleanAttribute(value);

/** The radius of the corners behind a label. */
export const borderRadius = (value: unknown): number => numberAttribute(value, 2);

/** The width of the area that reacts to a pointer. */
export const interactionWidthOf = (value: unknown): number => numberAttribute(value, defaults.edgeInteractionWidth);

const defaultPadding: [number, number] = [2, 4];

/** The space around a label. */
export const paddingOf = (value: [number, number] | undefined): [number, number] => value ?? defaultPadding;
