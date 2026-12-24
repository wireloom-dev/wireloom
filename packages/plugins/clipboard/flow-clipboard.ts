import type { Signal } from '@angular/core';
import type { Edge, Node, XYPosition } from '@wireloom/kernel';

/** Nodes with the edges between them. */
export interface ClipboardContent {
  /**
   * The nodes. One whose parent is not among them has a `position` measured from the origin of the flow it comes
   * from.
   */
  readonly nodes: readonly Node[];
  /** The edges. */
  readonly edges: readonly Edge[];
}

/** The ids of what an operation was about. */
export interface ClipboardResult {
  /** The ids of the nodes. */
  readonly nodes: readonly string[];
  /** The ids of the edges. */
  readonly edges: readonly string[];
}

/** Where to paste. */
export interface PasteOptions {
  /** Where the middle of the pasted nodes comes to be, in flow coordinates. */
  readonly position?: XYPosition;
}

/**
 * Decides what of a content may be pasted. What it returns gets new ids afterwards.
 *
 * @param content - what is about to be pasted
 * @param outside - whether it comes from outside of this page: another tab, another site, or a text somebody wrote
 * @returns the content, a part of it, or `null` to paste nothing
 */
export type ClipboardFilter = (content: ClipboardContent, outside: boolean) => ClipboardContent | null;

/** Copy and paste of one flow. */
export interface FlowClipboard {
  /** Whether a node is selected, so that there is something to copy, cut or duplicate. */
  readonly canCopy: Signal<boolean>;
  /** Whether there may be something to paste. What is in the system clipboard is not known before it is read. */
  readonly canPaste: Signal<boolean>;
  /**
   * Copies the selected nodes with their children and the edges between them. A selected edge that ends at another
   * node stays out.
   *
   * @returns what was copied
   */
  copy(): Promise<ClipboardResult>;
  /**
   * Copies the selected nodes and deletes them as the delete key does: one that cannot be deleted stays, and
   * `beforeDelete` is asked.
   *
   * @returns what was deleted
   */
  cut(): Promise<ClipboardResult>;
  /**
   * Pastes and selects what was copied, with new ids, as one transaction.
   *
   * @param options - where to; at the pointer or beside the originals by default
   * @returns what was added; nothing when the clipboard has nothing for a flow
   */
  paste(options?: PasteOptions): Promise<ClipboardResult>;
  /**
   * Copies the selected nodes to a place beside them and selects the copies, as one transaction. The clipboard stays
   * as it is, and a copy of a child stays with the parent.
   *
   * @returns what was added
   */
  duplicate(): Promise<ClipboardResult>;
}
