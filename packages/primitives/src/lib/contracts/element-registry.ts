import type { FlowPart, FlowTarget, InteractionBoundary, Unregister } from '../types';

/**
 * Which element is which part of the flow.
 *
 * - **Invariant.** An element is one part and may be a boundary as well. What an element is comes
 *   from here, never from its class or its attributes. The exceptions are upstream's `nodrag`,
 *   `nopan`, `nowheel` and `nokey` classes and the `dragHandle` selector of a node.
 * - **Updates.** Directives register while they are created and unregister when they are destroyed.
 * - **Server.** Registering works and keeps nothing.
 */
export abstract class ElementRegistry {
  /**
   * Says what an element is.
   *
   * @param element - the element
   * @param part - what it is; a function when an id can change
   */
  abstract register(element: Element, part: FlowPart | (() => FlowPart)): Unregister;

  /**
   * Makes an element opt out of one kind of interaction, for everything inside it.
   *
   * @param element - the element
   * @param boundary - the kind
   * @param enabled - whether it holds; asked for every sample
   */
  abstract registerBoundary(element: Element, boundary: InteractionBoundary, enabled?: () => boolean): Unregister;

  /**
   * What an event hit. The cost follows the depth of the DOM, not the number of nodes.
   *
   * @param path - the composed path of the event, the innermost element first
   * @param root - the element of the flow, where the search ends
   */
  abstract resolve(path: readonly EventTarget[], root: Element): FlowTarget;

  /**
   * The element of a node or an edge, to observe it or to focus it.
   *
   * @param kind - a node or an edge
   * @param id - its id
   */
  abstract elementOf(kind: 'node' | 'edge', id: string): Element | null;
}
