import type { Signal } from '@angular/core';
import type { Unregister } from '../types';

/**
 * Writes what the elements of nodes, handles and edges show, for the whole flow in one pass per change detection.
 *
 * An `effect` in each element does the same at a higher price: every one is made, linked to what it reads and
 * asked again on its own, and with thousands of elements that is a third of the first render (ADR-0032).
 *
 * - **Invariant.** Only the elements of nodes and edges that have changed are written, never all of them because
 *   one has. A write that throws reaches the `ErrorHandler` and stops no other.
 * - **Updates.** In the change detection after the change, before the templates of the elements run. The element of
 *   a node or an edge that has gone, or is hidden, is written after them: it has mostly gone as well.
 * - **Server.** The same as in the browser.
 */
export abstract class FlowWriter {
  /**
   * Writes the element of a node or an edge now, and again whenever it may look different: it has changed, or for a
   * node its place, its size or its handles, for an edge its ends or its stacking order. A handle is written again
   * only for what all handles {@link follow}; what is its own, its element writes itself.
   *
   * @param kind - what the element shows
   * @param id - the node, the edge or the node of the handle
   * @param write - reads it and writes to the element. It runs outside of a reactive context.
   */
  abstract write(kind: 'node' | 'edge' | 'handle', id: string, write: () => void): Unregister;
  /**
   * Writes the elements of all nodes, all edges or all handles again when a signal has another value, such as an
   * option they all follow.
   *
   * @param kind - which elements
   * @param source - what they have in common
   */
  abstract follow(kind: 'node' | 'edge' | 'handle', source: Signal<unknown>): Unregister;
}
