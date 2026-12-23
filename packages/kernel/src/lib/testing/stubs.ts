import { describe, expect, it } from 'vitest';

/** Every function a barrel exports, directly, on an object or on a class instance. */
function functionsOf(name: string, value: unknown): [string, () => unknown][] {
  if (typeof value === 'function' && !/^class\b/.test(Function.prototype.toString.call(value))) {
    return [[name, value as () => unknown]];
  }
  const holder: object = typeof value === 'function' ? (Reflect.construct(value, []) as object) : (value as object);
  return Reflect.ownKeys(holder).flatMap((key) => {
    const member: unknown = Reflect.get(holder, key);
    return typeof member === 'function' ? [[`${name}.${String(key)}`, member as () => unknown]] : [];
  });
}

/** Holds the stubs of a directory to their promise. Delete the spec when the directory is implemented. */
export function describeStubs(barrel: object, workPackage: string): void {
  describe(`stubs of ${workPackage}`, () => {
    it.each(Object.entries(barrel).flatMap(([name, value]) => functionsOf(name, value)))('%s throws', (_, stub) => {
      expect(stub).toThrow(workPackage);
    });
  });
}
