import type { FlowToolIssue, JsonValue } from '@wireloom/kernel';

/*
 * Plain JSON data and what may be wrong with it. Nothing in this file knows a flow.
 */

/** An object of JSON data. */
export type JsonObject = Readonly<Record<string, JsonValue | undefined>>;

export const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether an object has a property of its own. What is `undefined` is not there, as in JSON. */
export const has = (value: object, name: string): boolean =>
  Object.hasOwn(value, name) && Reflect.get(value, name) !== undefined;

/** Whether `seen`, which is JSON data, says all there is to say about a value. */
export function isSame(value: unknown, seen: unknown): boolean {
  if (Object.is(value, seen)) return true;
  if (typeof value !== 'object' || typeof seen !== 'object' || !value || !seen) return value === seen;
  if (Array.isArray(value) !== Array.isArray(seen)) return false;
  const names = Object.keys(seen).filter((name) => has(seen, name));
  return (
    names.length === Object.keys(value).filter((name) => has(value, name)).length &&
    names.every((name) => has(value, name) && isSame(Reflect.get(value, name), Reflect.get(seen, name)))
  );
}

/** Writes a path as a JSON Pointer. */
export const toPointer = (...path: readonly (string | number)[]): string =>
  path.map((part) => `/${String(part).replaceAll('~', '~0').replaceAll('/', '~1')}`).join('');

/** How many issues an agent gets at once. */
const maxIssues = 20;

/** Why a change of the shared state is refused. Thrown by the functions of this directory, and never let out of it. */
export class Refused extends Error {
  readonly issues: readonly FlowToolIssue[];

  /**
   * @param issues - what is wrong, written for a model
   * @param code - `invalid-input` for what is wrong in any diagram, `rejected` for what is wrong in this one
   */
  constructor(
    issues: readonly FlowToolIssue[],
    readonly code: 'invalid-input' | 'rejected' = 'rejected',
  ) {
    super('The shared state was not changed.');
    this.issues = issues.slice(0, maxIssues);
  }
}
