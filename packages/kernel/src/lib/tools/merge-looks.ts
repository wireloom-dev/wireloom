import type { Edge, Node } from '../model/index.js';
import { lookSchemasOf } from './full-access.js';

/** `borderColor` and `border-color` are one property. */
const cssName = (name: string): string =>
  name.startsWith('--') ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** A style with some properties changed; what is `null` goes. */
function mergeStyle(before: object, change: object | null): object | undefined {
  if (change === null) return undefined;
  const changed = new Set(Object.keys(change).map(cssName));
  const entries = [
    ...Object.entries(before).filter(([name]) => !changed.has(cssName(name))),
    ...Object.entries(change).filter(([, value]) => value !== null),
  ];
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/**
 * The looks an agent wants, put on the ones an element has: a style is changed property by property, and `null` takes
 * something away.
 *
 * @param kind - whether it is a node or an edge
 * @param wanted - the fields the agent sent, already checked with `lookIssues` or `fullLookIssues`
 * @param current - the element as it is now; `undefined` for a new one
 * @param parse - the declarations of a style that is written as a text
 * @returns the fields to write. One that goes is `undefined`
 */
export function mergeLooks<Fields extends object>(
  kind: 'node' | 'edge',
  wanted: Fields,
  current: Node | Edge | undefined,
  parse: (style: string) => object,
): Fields {
  const looks: Record<string, unknown> = {};
  for (const [name, schema] of Object.entries(lookSchemasOf('full')[kind])) {
    if (!Object.hasOwn(wanted, name)) continue;
    const value = Reflect.get(wanted, name) as unknown;
    const before: unknown = current && Reflect.get(current, name);
    looks[name] =
      typeof schema.additionalProperties === 'object'
        ? mergeStyle(typeof before === 'string' ? parse(before) : (before ?? {}), value as object | null)
        : (value ?? undefined);
  }
  return { ...wanted, ...looks };
}
