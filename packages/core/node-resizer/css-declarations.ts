import type { StyleDeclarations } from '@wireloom/kernel';

const withoutUnit = /opacity|z-index|^(scale|zoom)$/;

/**
 * Declarations as Angular takes them. Data written for React has names such as `borderRadius`, and numbers
 * that are pixels.
 *
 * @param style - a string or declarations by name
 */
export function toCssDeclarations(style: StyleDeclarations | undefined): StyleDeclarations | undefined {
  if (typeof style !== 'object') return style;
  return Object.fromEntries(
    Object.entries(style).map(([key, value]) => {
      const name = key.startsWith('--') ? key : key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      const isLength = typeof value === 'number' && value !== 0 && !name.startsWith('--') && !withoutUnit.test(name);
      return [name, isLength ? `${String(value)}px` : value];
    }),
  );
}
