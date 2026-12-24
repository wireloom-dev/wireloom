/**
 * The body of a stub. The work package that owns the file replaces it.
 *
 * @param workPackage - who builds it
 * @param unused - the parameters of the stub, so they can keep their names
 */
export function notImplemented(workPackage: `WP-${string}`, ...unused: readonly unknown[]): never {
  throw new Error(`Not implemented yet: ${workPackage}.`, { cause: unused });
}
