import type { StyleDeclarations } from '@wireloom/kernel';

/**
 * CSS declarations by the name of the property as a stylesheet writes it.
 *
 * @internal
 */
export type Declarations = Readonly<Record<string, string>>;

/** The properties whose numbers are not pixels, as in React, which wrote many of the documents this library reads. */
const unitless =
  /^(-[a-z]+-)?(animation-iteration-count|aspect-ratio|border-image-(outset|slice|width)|columns|column-count|flex|flex-grow|flex-shrink|font-weight|grid-(area|(row|column)(-start|-end|-span)?)|line-clamp|line-height|opacity|order|orphans|scale|tab-size|widows|z-index|zoom|(fill|flood|stop|stroke)-opacity|stroke-(dasharray|dashoffset|miterlimit|width))$/;

/** A declaration in a string. A semicolon in quotes or in `url(…)` does not end it. */
const declaration = /([\w-]+)\s*:\s*((?:[^;"'(]|"[^"]*"|'[^']*'|\([^)]*\))+)/g;

const cssName = (name: string): string =>
  name.startsWith('--') ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`).replace(/^ms-/, '-ms-');

/**
 * The style of a node or an edge, whichever way the application wrote it: as a string, or as an object with
 * names in camel case or in kebab case. A number is in pixels unless the property takes a plain number.
 *
 * @internal
 * @param style - the style
 */
export function toDeclarations(style: StyleDeclarations | undefined): Declarations {
  if (!style) return {};
  if (typeof style === 'string') {
    const text = style.replace(/\/\*[^]*?\*\//g, '');
    return Object.fromEntries(
      Array.from(text.matchAll(declaration), ([, name = '', value = '']) => [cssName(name), value.trim()]),
    );
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(style)) {
    if (value === null || value === undefined || value === '') continue;
    const name = cssName(key);
    const plain = typeof value === 'string' || value === 0 || name.startsWith('--') || unitless.test(name);
    result[name] = plain ? String(value).trim() : `${String(value)}px`;
  }
  return result;
}
