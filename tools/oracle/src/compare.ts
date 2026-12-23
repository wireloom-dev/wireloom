/** How two results are compared, and how a value is written down (golden files, fixtures). */

const NUMBERS = /(-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)/i;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const definedKeys = (value: Record<string, unknown>): string[] =>
  Object.keys(value).filter((key) => value[key] !== undefined);

function sameNumber(a: number, b: number, tolerance: number): boolean {
  return a === b || (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= tolerance;
}

/** Strings with numbers in them (SVG paths, CSS transforms) get the tolerance per number. */
function sameString(a: string, b: string, tolerance: number): boolean {
  if (a === b) return true;
  if (tolerance === 0) return false;
  const left = a.split(NUMBERS);
  const right = b.split(NUMBERS);
  return (
    left.length === right.length &&
    left.every((part, index) => {
      const other = right[index] ?? '';
      // Splitting on a capture group puts the numbers at the odd positions.
      return index % 2 === 1 ? sameNumber(Number(part), Number(other), tolerance) : part === other;
    })
  );
}

/**
 * The first difference between two results, or `null` when they match. Numbers may differ by
 * `tolerance` (absolute); `-0` equals `0` and `NaN` equals `NaN`. A property that is `undefined`
 * equals a missing one, prototypes are ignored, and the order of maps, sets and arrays counts.
 *
 * @param ours - result of the kernel function
 * @param theirs - result of the upstream function
 * @param tolerance - largest accepted absolute difference of two numbers
 */
export function difference(ours: unknown, theirs: unknown, tolerance = 0, path = '$'): string | null {
  const mismatch = `${path}: ours ${toSource(ours)}, theirs ${toSource(theirs)}`;
  if (typeof ours === 'number' && typeof theirs === 'number') {
    return sameNumber(ours, theirs, tolerance) ? null : mismatch;
  }
  if (typeof ours === 'string' && typeof theirs === 'string') {
    return sameString(ours, theirs, tolerance) ? null : mismatch;
  }
  if (!isObject(ours) || !isObject(theirs)) return Object.is(ours, theirs) ? null : mismatch;

  if (ours instanceof Map || theirs instanceof Map) {
    if (!(ours instanceof Map && theirs instanceof Map)) return mismatch;
    return difference([...ours], [...theirs], tolerance, path);
  }
  if (ours instanceof Set || theirs instanceof Set) {
    if (!(ours instanceof Set && theirs instanceof Set)) return mismatch;
    return difference([...ours], [...theirs], tolerance, path);
  }
  if (Array.isArray(ours) !== Array.isArray(theirs)) return mismatch;
  if (Array.isArray(ours) && Array.isArray(theirs) && ours.length !== theirs.length) {
    return `${path}: ours has ${String(ours.length)} items, theirs ${String(theirs.length)}`;
  }

  for (const key of new Set([...definedKeys(ours), ...definedKeys(theirs)])) {
    const found = difference(ours[key], theirs[key], tolerance, `${path}.${key}`);
    if (found !== null) return found;
  }
  return null;
}

/** A JavaScript literal of a value, so that a failing input can be pasted into a test. */
export function toSource(value: unknown): string {
  if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (!isObject(value)) return String(value);
  if (value instanceof Map) return `new Map(${toSource([...value])})`;
  if (value instanceof Set) return `new Set(${toSource([...value])})`;
  if (Array.isArray(value)) return `[${value.map(toSource).join(', ')}]`;
  const entries = Object.entries(value).map(([key, item]) => {
    const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
    return `${name}: ${toSource(item)}`;
  });
  return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
}

/** Plain JSON for a value, keeping what JSON would lose: `NaN`, infinities, `-0`, maps and sets. */
export function encode(value: unknown): unknown {
  if (typeof value === 'number') {
    if (Object.is(value, -0)) return { $number: '-0' };
    return Number.isFinite(value) ? value : { $number: String(value) };
  }
  if (value === undefined) return { $undefined: true };
  if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
    throw new TypeError(`Not plain data: ${typeof value}`);
  }
  if (!isObject(value)) return value;
  if (value instanceof Map) return { $map: encode([...value]) };
  if (value instanceof Set) return { $set: encode([...value]) };
  if (Array.isArray(value)) return value.map(encode);
  return Object.fromEntries(definedKeys(value).map((key) => [key, encode(value[key])]));
}

/** The inverse of {@link encode}. */
export function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (!isObject(value)) return value;
  if ('$number' in value) return Number(value['$number']);
  if ('$undefined' in value) return undefined;
  if ('$map' in value) return new Map(decode(value['$map']) as [unknown, unknown][]);
  if ('$set' in value) return new Set(decode(value['$set']) as unknown[]);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]));
}
