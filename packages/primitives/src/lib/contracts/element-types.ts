import type { Signal } from '@angular/core';
import type { Unregister } from '../types';

/** A type of node or edge that can be drawn. */
export interface ElementType {
  /** The name, as in the field `type`. */
  readonly type: string;
  /** Whether the application draws it, and not the kit. */
  readonly custom: boolean;
}

/** The types of nodes and edges that something draws. */
export interface ElementTypeLists {
  /** The types of nodes. */
  readonly nodes: Signal<readonly ElementType[]>;
  /** The types of edges. */
  readonly edges: Signal<readonly ElementType[]>;
}

/**
 * Which types of nodes and edges the flow can draw. The runtime draws nothing by type, so the kit says it; without the
 * kit nobody knows, and both lists are `undefined`.
 *
 * - **Invariant.** The last one that is connected counts.
 * - **Updates.** With the types of the application.
 * - **Server.** The same as in the browser.
 */
export abstract class ElementTypes {
  /** The types of nodes, or `undefined` when nobody has said them. */
  abstract readonly nodes: Signal<readonly ElementType[] | undefined>;
  /** The types of edges, or `undefined` when nobody has said them. */
  abstract readonly edges: Signal<readonly ElementType[] | undefined>;

  /**
   * Says which types are drawn.
   *
   * @param types - the lists, which may change
   */
  abstract connect(types: ElementTypeLists): Unregister;
}
