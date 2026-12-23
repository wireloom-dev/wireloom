// A small reader for the stylesheets of the workspace and of upstream: rules, declarations, at-rules,
// native nesting (`&`, and the `&-suffix` form upstream's sources use) and relative `@import`.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const COMMENT_OR_STRING = /\/\*[\s\S]*?\*\/|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g;

export const squash = (text) => text.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();

/** Splits at `separator`, but not inside parentheses, brackets or strings. */
export function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === '\\') i++;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === separator && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts.map(squash).filter(Boolean);
}

/** `[{ prelude, body }]` for blocks, `[{ prelude }]` for statements ending in `;`. */
function statements(css) {
  const found = [];
  let depth = 0;
  let quote = '';
  let from = 0;
  let open = 0;
  for (let i = 0; i < css.length; i++) {
    const char = css[i];
    if (quote) {
      if (char === '\\') i++;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '{') {
      if (depth++ === 0) open = i;
    } else if (char === '}') {
      if (--depth === 0) {
        found.push({ prelude: squash(css.slice(from, open)), body: css.slice(open + 1, i) });
        from = i + 1;
      }
    } else if (char === ';' && depth === 0) {
      found.push({ prelude: squash(css.slice(from, i)) });
      from = i + 1;
    }
  }
  found.push({ prelude: squash(css.slice(from)) });
  return found.filter((statement) => statement.prelude || statement.body);
}

const nest = (parents, children) =>
  parents.length === 0
    ? children
    : parents.flatMap((parent) =>
        children.map((child) => (child.includes('&') ? child.replaceAll('&', parent) : `${parent} ${child}`)),
      );

/**
 * Reads a stylesheet and what it imports.
 * Returns `{ layers, keyframes, rules: [{ context, selector, declarations: [[property, value]] }] }`,
 * with one entry per selector of a list, in cascade order.
 */
export function readStylesheet(file, into = { layers: new Set(), keyframes: new Set(), rules: [] }, context = []) {
  const css = readFileSync(file, 'utf8').replace(COMMENT_OR_STRING, (match, string) => string ?? ' ');

  const walk = (source, at, selectors) => {
    const declarations = [];
    const blocks = [];
    for (const { prelude, body } of statements(source)) {
      const [, name, params] = /^@([\w-]+) ?(.*)$/.exec(prelude) ?? [];
      if (name === 'import') {
        const [, path, layer] = /^['"]([^'"]+)['"](?: layer\(([^)]*)\))?/.exec(params) ?? [];
        if (!path) throw new Error(`${file}: cannot follow "${prelude}"`);
        if (layer) into.layers.add(layer);
        readStylesheet(resolve(dirname(file), path), into, layer ? [...at, `@layer ${layer}`] : at);
      } else if (name === 'layer') {
        for (const layer of splitTopLevel(params, ',')) into.layers.add(layer);
        if (body !== undefined) blocks.push(() => walk(body, [...at, prelude], selectors));
      } else if (name === 'keyframes') {
        into.keyframes.add(params);
      } else if (name) {
        if (body !== undefined) blocks.push(() => walk(body, [...at, prelude], selectors));
      } else if (body !== undefined) {
        blocks.push(() => walk(body, at, nest(selectors, splitTopLevel(prelude, ','))));
      } else {
        const colon = prelude.indexOf(':');
        declarations.push([prelude.slice(0, colon).trim(), prelude.slice(colon + 1).trim()]);
      }
    }
    // A rule that only wraps nested rules styles nothing itself, and a build drops it.
    if (declarations.length > 0) {
      for (const selector of selectors) into.rules.push({ context: at.join(' '), selector, declarations });
    }
    for (const block of blocks) block();
  };

  walk(css, context, []);
  return into;
}
