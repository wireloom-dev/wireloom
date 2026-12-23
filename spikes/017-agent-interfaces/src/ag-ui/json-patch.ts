// RFC 6902, atomically, over plain JSON. `@ag-ui/client` uses fast-json-patch but does not re-export it.
export interface PatchOperation {
  readonly op: string;
  readonly path: string;
  readonly from?: string;
  readonly value?: unknown;
}

type Container = Record<string, unknown> | unknown[];

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/** Returns a patched copy, or throws and leaves `document` as it was. */
export function applyJsonPatch<T>(document: T, operations: readonly PatchOperation[]): T {
  let root: unknown = structuredClone(document);
  const parts = (pointer: string): string[] => {
    if (!pointer.startsWith('/')) throw new Error(`unsupported pointer "${pointer}"`);
    const keys = pointer
      .slice(1)
      .split('/')
      .map((p) => p.replaceAll('~1', '/').replaceAll('~0', '~'));
    if (keys.some((key) => FORBIDDEN.has(key))) throw new Error(`reserved name in "${pointer}"`);
    return keys;
  };
  const locate = (pointer: string): [Container, string] => {
    const keys = parts(pointer);
    const last = keys.pop() ?? '';
    let at = root;
    for (const key of keys) at = read(at as Container, key, pointer);
    if (typeof at !== 'object' || at === null) throw new Error(`no such path "${pointer}"`);
    return [at as Container, last];
  };
  const read = (at: Container, key: string, pointer: string): unknown => {
    if (typeof at !== 'object' || at === null || !Object.hasOwn(at, key)) throw new Error(`no such path "${pointer}"`);
    return (at as Record<string, unknown>)[key];
  };
  const remove = (pointer: string): unknown => {
    const [at, key] = locate(pointer);
    const value = read(at, key, pointer);
    if (Array.isArray(at)) at.splice(Number(key), 1);
    else delete at[key];
    return value;
  };
  const add = (pointer: string, value: unknown): void => {
    const [at, key] = locate(pointer);
    if (!Array.isArray(at)) at[key] = value;
    else {
      const index = key === '-' ? at.length : Number(key);
      if (!Number.isInteger(index) || index < 0 || index > at.length) throw new Error(`bad index in "${pointer}"`);
      at.splice(index, 0, value);
    }
  };
  for (const operation of operations) {
    const { op, path } = operation;
    const value = structuredClone(operation.value);
    if (op === 'add') add(path, value);
    else if (op === 'remove') remove(path);
    else if (op === 'replace') (remove(path), add(path, value));
    else if (op === 'move') add(path, remove(operation.from ?? ''));
    else if (op === 'copy') {
      const [at, key] = locate(operation.from ?? '');
      add(path, structuredClone(read(at, key, operation.from ?? '')));
    } else if (op === 'test') {
      const [at, key] = locate(path);
      if (JSON.stringify(read(at, key, path)) !== JSON.stringify(value)) throw new Error(`test failed at "${path}"`);
    } else throw new Error(`unknown operation "${op}"`);
  }
  return root as T;
}
