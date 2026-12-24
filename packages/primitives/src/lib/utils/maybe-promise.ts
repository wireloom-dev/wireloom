import type { MaybePromise } from '../types';

/**
 * Goes on with a value that may come later. When it is there already, `next` runs at once, so a
 * flow without asynchronous guards stays synchronous.
 *
 * @param value - a value or a promise of it
 * @param next - what to do with it
 */
export function whenReady<T, Result>(value: MaybePromise<T>, next: (value: T) => Result): MaybePromise<Result> {
  return value instanceof Promise ? value.then(next) : next(value);
}
