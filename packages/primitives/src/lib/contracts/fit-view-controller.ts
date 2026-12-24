import type { Signal } from '@angular/core';
import type { FitViewOptions } from '@wireloom/kernel';

/**
 * Shows all nodes, once at the start and when asked.
 *
 * - **Invariant.** A request waits until the nodes it needs are measured. A newer request replaces
 *   one that waits, and both promises resolve with the answer of the newer one.
 * - **Updates.** At once when all sizes are known, otherwise right after the measurement. A fit is done
 *   again after the next render when that has brought other nodes, so an application can write its nodes and
 *   ask for a fit in one handler. The promise settles after that render.
 * - **Server.** The first fit is part of the first viewport of `ViewportState` when the size of the container
 *   and of the nodes is known. `fitView()` answers `false`.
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
