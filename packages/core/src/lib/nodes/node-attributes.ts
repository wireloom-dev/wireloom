import type { DomAttributes } from '@wireloom/kernel';

/** Attributes by name; the ones that are not there are absent. */
export type Attributes = Readonly<Record<string, string>>;

/**
 * The names that have their own field or belong to the flow, as upstream's type excludes them, and handlers:
 * data is not code.
 */
const reserved = /^(id|style|class|classname|draggable|contenteditable|innerhtml|dangerouslysetinnerhtml|on.*)$/;

/**
 * The extra attributes of a node or an edge, as an element takes them. Written as React writes them: `true` is an
 * attribute without a value, `false` and `null` are no attribute, and `aria-` and `data-` attributes say `false`.
 *
 * @param attributes - the field `domAttributes`
 */
export function toAttributes(attributes: DomAttributes | undefined): Attributes {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(attributes ?? {})) {
    const name = key === 'tabIndex' ? 'tabindex' : key.toLowerCase();
    if (value === null || value === undefined || reserved.test(name) || !/^[a-z][\w.:-]*$/.test(name)) continue;
    if (typeof value !== 'boolean' || /^(aria|data)-/.test(name)) result[name] = String(value);
    else if (value) result[name] = '';
  }
  return result;
}
