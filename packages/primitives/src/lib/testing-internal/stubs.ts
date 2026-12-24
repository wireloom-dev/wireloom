/**
 * Checks what a stub promises until its work package replaces it: reading answers empty and
 * registering is harmless, writing says who builds it.
 *
 * @param workPackage - who builds it
 * @param writes - each has to throw
 */
export function expectNotImplemented(workPackage: string, writes: readonly (() => unknown)[]): void {
  for (const write of writes) expect(write, String(write)).toThrow(`Not implemented yet: ${workPackage}.`);
}
