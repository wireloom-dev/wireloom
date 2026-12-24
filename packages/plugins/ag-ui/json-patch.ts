import type { JsonValue } from '@wireloom/kernel';
import { Refused, has, isSame, toPointer } from './json';

/** One operation of a JSON Patch (RFC 6902), with its shape already checked. */
export interface PatchOperation {
  readonly op: 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';
  /** A JSON Pointer; `''` is the whole document. */
  readonly path: string;
  /** Where `move` and `copy` take the value from. */
  readonly from?: string;
  /** What `add`, `replace` and `test` are about. */
  readonly value?: JsonValue;
}

type Container = Record<string, JsonValue | undefined> | JsonValue[];

/** How many values the `copy` operations of one patch may make. A copy of a copy grows beyond every limit quickly. */
const maxCopied = 100_000;

/** Names that reach a prototype when a later copy or merge assigns them. */
const unsafeNames: ReadonlySet<string> = new Set(['__proto__', 'constructor']);

const nothing = 'There is nothing at this path.';

/**
 * The parts of a JSON Pointer.
 *
 * @param pointer - the text
 * @returns the names, or `undefined` when it is no pointer
 */
export function parsePointer(pointer: string): string[] | undefined {
  if (pointer === '') return [];
  if (!pointer.startsWith('/') || /~(?![01])/.test(pointer)) return undefined;
  return pointer
    .slice(1)
    .split('/')
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
}

/**
 * The document after a JSON Patch, all or nothing. The document is not changed: what the patch does not touch is the
 * same object in both, so a comparison finds quickly what is different.
 *
 * @param document - the document
 * @param operations - what to do, in this order
 * @throws Refused with the path of the operation that does not apply
 */
export function applyPatch(document: JsonValue, operations: readonly PatchOperation[]): JsonValue {
  let root = document;
  let copied = 0;
  /** The objects made here, which may be written to. */
  const own = new WeakSet();

  const fail = (at: number, message: string, member = 'path'): never => {
    throw new Refused([{ path: toPointer(at, member), message }]);
  };

  for (const [index, { op, path, from, value }] of operations.entries()) {
    const partsOf = (pointer: string, member: string): string[] => {
      const parts = parsePointer(pointer) ?? fail(index, 'This is not a JSON Pointer.', member);
      return parts.some((part) => unsafeNames.has(part)) ? fail(index, 'This name is not allowed.', member) : parts;
    };

    /** The key of a child in its parent, or `undefined` when there is no such child. */
    const keyOf = (parent: JsonValue | undefined, name: string): string | undefined => {
      if (typeof parent !== 'object' || parent === null) return undefined;
      return has(parent, name) && (!Array.isArray(parent) || /^\d+$/.test(name)) ? name : undefined;
    };

    const read = (parts: readonly string[], member: string): JsonValue => {
      let found: JsonValue | undefined = root;
      for (const part of parts) {
        const key = keyOf(found, part) ?? fail(index, nothing, member);
        found = Reflect.get(found as object, key) as JsonValue;
      }
      return found;
    };

    const owned = (container: JsonValue): Container => {
      if (own.has(container as object)) return container as Container;
      const copy = (
        Array.isArray(container) ? [...(container as JsonValue[])] : { ...(container as object) }
      ) as Container;
      own.add(copy);
      return copy;
    };

    /** The object or array a path ends in, ready to be written to. */
    const parentOf = (parts: readonly string[], member: string): Container => {
      const last = read(parts.slice(0, -1), member);
      if (typeof last !== 'object' || last === null) fail(index, nothing, member);
      let parent = owned(root);
      root = parent;
      for (const part of parts.slice(0, -1)) {
        const next = owned(Reflect.get(parent, part) as JsonValue);
        Reflect.set(parent, part, next);
        parent = next;
      }
      return parent;
    };

    const add = (parts: readonly string[], added: JsonValue): void => {
      const name = parts.at(-1);
      if (name === undefined) {
        root = added;
        return;
      }
      const parent = parentOf(parts, 'path');
      if (!Array.isArray(parent)) {
        parent[name] = added;
        return;
      }
      const at = name === '-' ? parent.length : /^(0|[1-9]\d*)$/.test(name) ? Number(name) : Infinity;
      if (at > parent.length) fail(index, 'The list has no such place.');
      parent.splice(at, 0, added);
    };

    const remove = (parts: readonly string[], member: string): void => {
      const name = parts.at(-1) ?? fail(index, 'The whole state cannot be removed.', member);
      read(parts, member);
      const parent = parentOf(parts, member);
      if (Array.isArray(parent)) parent.splice(Number(name), 1);
      else Reflect.deleteProperty(parent, name);
    };

    const clone = (original: JsonValue): JsonValue => {
      if ((copied += 1) > maxCopied) return fail(index, 'The patch copies too much.', 'from');
      if (typeof original !== 'object' || original === null) return original;
      if (Array.isArray(original)) return (original as readonly JsonValue[]).map(clone);
      return Object.fromEntries(
        Object.entries(original).flatMap(([name, part]) => (part === undefined ? [] : [[name, clone(part)]])),
      );
    };

    const target = partsOf(path, 'path');
    if (op === 'remove') {
      remove(target, 'path');
    } else if (op === 'move' || op === 'copy') {
      const source = partsOf(from ?? fail(index, 'is required', 'from'), 'from');
      const taken = read(source, 'from');
      if (op === 'copy') add(target, clone(taken));
      else if (path !== from) {
        if (source.length > 0 && path.startsWith(`${from ?? ''}/`)) fail(index, 'A value cannot be moved into itself.');
        remove(source, 'from');
        add(target, taken);
      }
    } else {
      const given = value === undefined ? fail(index, 'is required', 'value') : value;
      if (op === 'test') {
        if (!isSame(read(target, 'path'), given)) fail(index, 'The value at this path is another one.', 'value');
      } else if (op === 'replace' && target.length > 0) {
        read(target, 'path');
        const parent = parentOf(target, 'path');
        Reflect.set(parent, target.at(-1) ?? '', given);
      } else add(target, given);
    }
  }
  return root;
}
