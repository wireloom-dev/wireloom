import type { Signal } from '@angular/core';
import type { Dimensions, Viewport, XYPosition } from '@wireloom/kernel';

/** How somebody is shown to the others. */
export interface CollabUser {
  /** The name. It is shown as text, and no more than 40 characters of it. */
  readonly name: string;
  /**
   * The colour as `#rrggbb`. Without one, or with anything else, it is chosen by the number of the client.
   */
  readonly color?: string;
}

/** Somebody else in the same diagram. */
export interface CollabParticipant {
  /** The number of the client. A person with two windows is there twice. */
  readonly clientId: number;
  /** The name, an empty string without one. */
  readonly name: string;
  /** The colour as `#rrggbb`. */
  readonly color: string;
  /** Where the pointer is, in flow coordinates. `null` when it is not over the flow. */
  readonly cursor: XYPosition | null;
  /** What is selected: the first 200 ids of each. Something of it may be gone already. */
  readonly selection: {
    /** The nodes. */
    readonly nodes: readonly string[];
    /** The edges. */
    readonly edges: readonly string[];
  };
  /** What part of the diagram is visible there: the viewport, and the size of the flow in pixels. */
  readonly viewport: (Viewport & Dimensions) | null;
}

/** The collaboration of one flow. */
export interface FlowCollab {
  /** Everybody else who is there now, by the number of the client. */
  readonly participants: Signal<readonly CollabParticipant[]>;
  /**
   * Shares changes the flow does not know about: what the application has written to its own arrays, and every change
   * of a `controlled` flow. The transactions of the flow are shared without it.
   */
  publish(): void;
}
