import type { Signal } from '@angular/core';
import type { SelectionRect } from '@wireloom/kernel';

/** Ids of nodes and edges. */
export interface ElementIds {
  /** The nodes. */
  readonly nodes?: readonly string[];
  /** The edges. */
  readonly edges?: readonly string[];
}

/**
 * What is selected.
 *
 * - **Invariant.** The selection is the field `selected` of the nodes and edges; this service reads
 *   and writes it and keeps nothing of its own. Elements that cannot be selected are left out.
 * - **Updates.** Each method is one transaction and tells `(selectionChange)` once.
 * - **Server.** The selection of the data.
 */
export abstract class SelectionState {
  /** The ids of the selected nodes. */
  abstract readonly nodeIds: Signal<readonly string[]>;
  /** The ids of the selected edges. */
  abstract readonly edgeIds: Signal<readonly string[]>;
  /** The rectangle the user is drawing, in pixels of the container, or `null`. */
  abstract readonly rect: Signal<SelectionRect | null>;
  /** Whether the box around the selected nodes is shown. */
  abstract readonly boxActive: Signal<boolean>;

  /**
   * Adds to the selection.
   *
   * @param elements - what to select
   */
  abstract select(elements: ElementIds): void;
  /**
   * Takes away from the selection.
   *
   * @param elements - what to deselect
   */
  abstract deselect(elements: ElementIds): void;
  /**
   * Selects exactly these elements.
   *
   * @param elements - what to select
   */
  abstract replace(elements: ElementIds): void;
  /** Selects everything that can be selected. */
  abstract selectAll(): void;
  /** Deselects everything. */
  abstract clear(): void;
  /**
   * Shows the rectangle. For the marquee gesture.
   *
   * @param rect - the rectangle, `null` when it ends
   */
  abstract setRect(rect: SelectionRect | null): void;
  /**
   * Shows or hides the box around the selected nodes.
   *
   * @param active - whether to show it
   */
  abstract setBoxActive(active: boolean): void;
}
