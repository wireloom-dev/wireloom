import { booleanAttribute, numberAttribute } from '@angular/core';
import { defaults, type StyleDeclarations } from '@wireloom/kernel';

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

const WITHOUT_UNIT = /opacity|font-weight|line-height|miterlimit|z-index|^(scale|zoom)$/;

/**
 * Declarations of the application as Angular and the server take them. Data written for React has
 * names such as `strokeWidth`, and numbers that are pixels.
 *
 * @param style - a string or declarations by name
 */
export function toCssDeclarations(style: StyleDeclarations | undefined): StyleDeclarations | undefined {
  if (typeof style !== 'object') return style;
  return Object.fromEntries(
    Object.entries(style).map(([key, value]) => {
      if (key.startsWith('--')) return [key, value];
      const name = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      return [
        name,
        typeof value === 'number' && value !== 0 && !WITHOUT_UNIT.test(name) ? `${String(value)}px` : value,
      ];
    }),
  );
}
