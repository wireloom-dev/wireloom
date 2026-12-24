const DEPTH = 6;
const ITEMS = 50;
const TEXT = 300;
const LINES = 400;

/** What is left to write, for the whole of one value. */
interface Budget {
  lines: number;
}

const shorten = (text: string): string =>
  text.length > TEXT
    ? `${JSON.stringify(text.slice(0, TEXT))}… (${String(text.length)} characters)`
    : JSON.stringify(text);

const nameOf = (value: object): string => {
  const prototype = Object.getPrototypeOf(value) as { readonly constructor?: { readonly name?: unknown } } | null;
  const name = prototype?.constructor?.name;
  return typeof name === 'string' && name !== 'Object' ? `${name} ` : '';
};

/** Stands for a value that only running code of the application would tell. */
const getter = Symbol('getter');

const isListed = (value: object): value is Iterable<unknown> =>
  Array.isArray(value) || value instanceof Set || (ArrayBuffer.isView(value) && !(value instanceof DataView));

/** The fields of an object, or the numbered ones of an array, as far as they are shown. No getter is run. */
function* entriesOf(value: object): Generator<readonly [name: string, read: () => unknown]> {
  if (value instanceof Map) {
    for (const [key, item] of value) yield [typeof key === 'string' ? shorten(key) : typeof key, () => item as unknown];
  } else if (isListed(value)) {
    for (const item of value) yield ['', () => item];
  } else {
    // Not `Object.keys()`, which makes a list of all of them first.
    for (const key in value) {
      if (!Object.hasOwn(value, key)) continue;
      yield [
        /^[\w$]{1,80}$/.test(key) ? key : shorten(key),
        () => {
          const field = Object.getOwnPropertyDescriptor(value, key);
          return field?.get ? getter : (field?.value as unknown);
        },
      ];
    }
  }
}

function write(value: unknown, indent: string, around: readonly object[], budget: Budget): string {
  if (typeof value === 'string') return shorten(value);
  if (value === getter) return '(getter)';
  if (typeof value === 'bigint') return `${String(value)}n`;
  if ((typeof value !== 'object' && typeof value !== 'function') || value === null) return String(value);
  try {
    if (typeof value === 'function') return `ƒ ${value.name || 'anonymous'}`;
    if (around.includes(value)) return '(circular)';
    if (value instanceof Date) return `Date ${String(value)}`;
    const isList = isListed(value);
    const name = Array.isArray(value) ? '' : nameOf(value);
    const [start, end] = isList ? ['[', ']'] : ['{', '}'];
    const inner = `${indent}  `;
    const lines: string[] = [];
    let more = false;
    for (const [key, read] of entriesOf(value)) {
      if (around.length >= DEPTH || lines.length >= ITEMS || budget.lines <= 0) {
        more = true;
        break;
      }
      budget.lines -= 1;
      lines.push(`${inner}${key === '' ? '' : `${key}: `}${write(read(), inner, [...around, value], budget)}`);
    }
    if (more) {
      const size = (value as { readonly length?: unknown }).length;
      lines.push(`${inner}…${typeof size === 'number' && isList ? ` ${String(size - lines.length)} more` : ''}`);
    }
    return lines.length === 0 ? `${name}${start}${end}` : `${name}${start}\n${lines.join('\n')}\n${indent}${end}`;
  } catch {
    // A proxy, or an object of another frame.
    return '(cannot be read)';
  }
}

/**
 * A value of the application as text, for people. It copes with whatever is in there: cycles, functions, getters,
 * long texts and long lists, of which it shows the beginning.
 *
 * @param value - any value
 */
export function formatValue(value: unknown): string {
  return write(value, '', [], { lines: LINES });
}
