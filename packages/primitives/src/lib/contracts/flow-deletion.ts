import type { DeletedElements, DeleteElementsOptions } from '../types';

/**
 * Deletes nodes and edges with everything that depends on them.
 *
 * - **Invariant.** The children and the edges of a deleted node go with it. Elements that must not be
 *   deleted stay, and so do their parents' other children. The guards are asked once, for all.
 * - **Updates.** One transaction, then `(edgesDelete)`, `(nodesDelete)` and `(delete)`, each only when
 *   there is something to tell. Without an asynchronous guard it has happened when the method
 *   returns. The transaction has the meta of the one that is open around the call
 *   (`FlowTransactions.openMeta`), also when a guard answers later.
 * - **Server.** The same as in the browser.
 */
export abstract class FlowDeletion {
  /**
   * Deletes elements.
   *
   * @param elements - what to delete, by id
   * @returns what was deleted; nothing when a guard refused
   */
  abstract deleteElements(elements: DeleteElementsOptions): Promise<DeletedElements>;
}
