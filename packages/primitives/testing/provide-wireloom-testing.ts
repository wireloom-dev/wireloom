import type { Provider } from '@angular/core';
import type { Dimensions, Node, Position } from '@wireloom/kernel';

/** What `provideWireloomTesting()` says instead of a layout engine. */
export interface WireloomTestingOptions {
  /** The size of a node that has none, for all nodes or for each. */
  readonly nodeSize?: Dimensions | ((node: Node) => Dimensions);
  /** The side of the node a handle is on when nothing says so. */
  readonly handlePosition?: (node: Node, type: 'source' | 'target') => Position;
}

/**
 * Makes flows repeatable in tests: ids count up, transitions jump, and sizes come from the options,
 * so that edges have ends under jsdom.
 *
 * @param options - sizes and sides
 *
 * @example
 * ```ts
 * TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
 * ```
 */
export function provideWireloomTesting(options: WireloomTestingOptions = {}): Provider[] {
  throw new Error('Not implemented yet: WP-207.', { cause: options });
}
