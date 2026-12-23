/** The body of every stub. Not part of the public API. */
export const notImplemented = (workPackage: string): never => {
  throw new Error(`Not implemented yet: ${workPackage}.`);
};
