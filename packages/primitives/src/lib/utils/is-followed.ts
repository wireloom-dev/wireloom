import { createWatch, getActiveConsumer } from '@angular/core/primitives/signals';

/**
 * Whether the caller follows what it reads: a `computed`, an `effect` or a template. For anybody else a value is
 * worked out without a signal of its own, which with thousands of nodes is a good part of the first render.
 */
export const isFollowed = (): boolean => getActiveConsumer() !== null;

/**
 * Follows what a function reads, from now on. What a `computed` that nobody follows is made of is looked at again
 * with every read, and an `effect` follows nothing before its first run, which is after the first render.
 *
 * @returns ends it
 */
export function keepFollowed(read: () => void): () => void {
  const watch = createWatch(read, () => undefined, false);
  watch.run();
  return () => {
    watch.destroy();
  };
}
