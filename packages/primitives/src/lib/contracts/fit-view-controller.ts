import type { Signal } from '@angular/core';
import type { FitViewOptions } from '@wireloom/kernel';

/**
 * Shows all nodes, once at the start and when asked.
 *
 * - **Invariant.** A request waits until the nodes it needs are measured. A newer request replaces
 *   one that waits, and both promises resolve with the answer of the newer one.
 * - **Updates.** At once when all sizes are known, otherwise right after the measurement.
 * - **Server.** The first fit is computed when the size of the container and of the nodes is known.
 */
export abstract class FitViewController {
  /** Whether a request waits for a measurement. */
  abstract readonly pending: Signal<boolean>;

  /**
   * Shows all nodes, or some.
   *
   * @param options - which nodes, the padding and the transition
   * @returns whether the viewport was set; false without nodes
   */
  abstract fitView(options?: FitViewOptions): Promise<boolean>;
}
