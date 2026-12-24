/*
 * Copies a value of unknown origin into plain JSON data, with a bounded amount of work. It is the one
 * place that touches such a value: whatever reads the copy can trust its shape. Not part of the public API.
 */
import type { JsonValue } from '../model/index.js';

/** How much is read before the value is refused. */
export type PlainLimits = Readonly<{ maxDepth: number; maxItems: number; maxStringLength: number }>;

/** An array index or a property name. */
export type PathSegment = string | number;

/** Names that reach a prototype when a later copy or merge assigns them. */
export const unsafeNames: ReadonlySet<string> = new Set(['__proto__', 'constructor']);

/** Property names repeat in the path of every issue below them, so they are kept short. */
const maxNameLength = 256;

/** Writes a path as a JSON Pointer. */
export function toPointer(path: readonly PathSegment[]): string {
  return path.map((segment) => `/${String(segment).replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');
}

/** For a value that is trusted to have an end. */
export const noLimits: PlainLimits = { maxDepth: Infinity, maxItems: Infinity, maxStringLength: Infinity };

/** A copy of a value that is known to be plain data. */
export function clonePlain(value: JsonValue): JsonValue {
  return copyPlain(value, noLimits, () => true) ?? null;
}

/** Whether an object is a plain one, of this or another realm: its prototype is none, or has none. */
function isPlainObject(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}

/**
 * A copy of `value` as plain data. A part that is not plain data, or is beyond a limit, is reported and
 * left out; in an array `null` takes its place, as in JSON.
 *
 * @param value - anything
 * @param limits - how much to read
 * @param report - receives the path and the reason of each part left out. `false` ends the copy
 * @returns the copy, `undefined` when the value itself was left out
 */
export function copyPlain(
  value: unknown,
  limits: PlainLimits,
  report: (path: readonly PathSegment[], message: string) => boolean,
): JsonValue | undefined {
  const path: PathSegment[] = [];
  const ancestors = new Set<object>();
  let room = limits.maxItems;
  let ended = false;

  const refuse = (message: string): JsonValue | undefined => {
    if (!report(path, message)) ended = true;
    return undefined;
  };
  const refuseSize = (): JsonValue | undefined => {
    refuse(`has too many items: at most ${String(limits.maxItems)} values in the whole input`);
    ended = true;
    return undefined;
  };

  function copy(current: unknown): JsonValue | undefined {
    switch (typeof current) {
      case 'string':
        return current.length <= limits.maxStringLength
          ? current
          : refuse(`is too long: at most ${String(limits.maxStringLength)} characters`);
      case 'number':
        return Number.isFinite(current) ? current : refuse('must be a finite number');
      case 'boolean':
        return current;
      case 'object':
        return current === null ? null : copyObject(current);
      default:
        return refuse(`must be plain data, not ${current === undefined ? 'undefined' : `a ${typeof current}`}`);
    }
  }

  function copyObject(current: object): JsonValue | undefined {
    if (ancestors.has(current)) return refuse('refers to itself');
    if (ancestors.size >= limits.maxDepth) {
      return refuse(`is nested too deeply: at most ${String(limits.maxDepth)} levels`);
    }
    ancestors.add(current);
    const result = Array.isArray(current) ? copyArray(current) : copyProperties(current);
    ancestors.delete(current);
    return result;
  }

  function copyArray(current: readonly unknown[]): JsonValue | undefined {
    // Asked before anything is read: an array can claim a length it has no items for.
    const { length } = current;
    if (!(length >= 0 && length <= room)) return refuseSize();
    room -= length;
    const result: JsonValue[] = [];
    for (let index = 0; index < length && !ended; index++) {
      path.push(index);
      result.push(copy(current[index]) ?? null);
      path.pop();
    }
    return result;
  }

  function copyProperties(current: object): JsonValue | undefined {
    if (!isPlainObject(current)) return refuse('must be plain data, not an instance of a class');
    const entries: [string, JsonValue][] = [];
    // A loop that can stop, instead of a list of all keys.
    for (const name in current) {
      if (!Object.hasOwn(current, name)) continue;
      if (room-- <= 0) return refuseSize();
      if (name.length > maxNameLength) {
        refuse(`has a property name that is too long: at most ${String(maxNameLength)} characters`);
      } else {
        path.push(name);
        if (unsafeNames.has(name)) {
          refuse('is not allowed as a property name');
        } else {
          const child = (current as Record<string, unknown>)[name];
          // As in JSON, a property that is undefined is not there.
          const copied = child === undefined ? undefined : copy(child);
          if (copied !== undefined) entries.push([name, copied]);
        }
        path.pop();
      }
      if (ended) break;
    }
    // Unlike an assignment, this defines the properties, whatever their names are.
    return Object.fromEntries(entries);
  }

  return copy(value);
}
