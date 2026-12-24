import type { TemplateRef } from '@angular/core';
import type { XYPosition } from '@wireloom/primitives';

/** What a context menu can be about. */
export type ContextMenuKind = 'node' | 'edge' | 'selection' | 'pane';

/**
 * What a menu is about: what was right-clicked, not what is selected. It is plain data and the input of the
 * command of each entry.
 */
export interface ContextMenuTarget {
  /** What was right-clicked. */
  readonly kind: ContextMenuKind;
  /** The node of a `node` menu, the selected nodes of a `selection` menu, else empty. */
  readonly nodes: string[];
  /** The edge of an `edge` menu, the selected edges of a `selection` menu, else empty. */
  readonly edges: string[];
  /** Where the menu was asked for, in flow coordinates, for a command that adds something there. */
  readonly position: XYPosition;
}

/** One template for every menu, or one per kind. A kind without a template keeps the menu of the browser. */
export type ContextMenuTemplates =
  TemplateRef<unknown> | Readonly<Partial<Record<ContextMenuKind, TemplateRef<unknown>>>>;
