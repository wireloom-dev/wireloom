import type { DomAttributes } from '@wireloom/kernel';
import type { AttributeValues } from '../handle/attribute-writer';

/**
 * The names that have their own field or belong to the flow, as upstream's type excludes them, and handlers:
 * data is not code.
 */
const reserved = /^(id|style|class|classname|draggable|contenteditable|innerhtml|dangerouslysetinnerhtml|on.*)$/;

/**
 * The extra attributes of a node or an edge, as an element takes them. Written as React writes them: `true` is an
 * attribute without a value, `false` and `null` take away the one of the library, and `aria-` and `data-` attributes say `false`.
 *
 * @param attributes - the field `domAttributes`
 */
export function toAttributes(attributes: DomAttributes | undefined): AttributeValues {
  const result: Record<string, string | null> = {};
  for (const [key, value] of Object.entries(attributes ?? {})) {
    const name = key === 'tabIndex' ? 'tabindex' : key.toLowerCase();
    if (reserved.test(name) || !/^[a-z][\w.:-]*$/.test(name)) continue;
    if (value === null || value === undefined) result[name] = null;
    else if (typeof value !== 'boolean' || /^(aria|data)-/.test(name)) result[name] = String(value);
    else result[name] = value ? '' : null;
  }
  return result;
}
