/* Not part of the public API. */

/**
 * Tag for SVG path data. Numbers are written as JavaScript writes them, which is what makes the strings
 * equal to upstream's; the lint rules allow no number in an untagged template.
 */
export const pathData = (strings: TemplateStringsArray, ...numbers: number[]): string =>
  String.raw(strings, ...numbers);
