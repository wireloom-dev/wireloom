import type { Injector, Signal, TemplateRef } from '@angular/core';
import type { PortalTarget, Unregister } from '../types';

/** A template that is rendered in another layer. */
export interface PortalEntry {
  /** The template. */
  readonly template: TemplateRef<unknown>;
  /** The injector of the place it was declared in, so the node or edge around it can be injected. */
  readonly injector: Injector;
}

/**
 * Templates that are rendered in another layer than the one they are declared in. No DOM node is
 * ever moved.
 *
 * - **Invariant.** The entries of a target keep the order they were added in; what is on top is a
 *   matter of CSS. Server and browser have to add in the same order in the first render, or
 *   hydration fails: add while a directive is created or gets its inputs, never in an effect.
 * - **Updates.** An outlet follows `entries` in the change detection that adds one, because the
 *   outlets come after the parts that declare portals or are refreshed again.
 * - **Server.** The same as in the browser.
 */
export abstract class PortalRegistry {
  /**
   * The templates of a layer.
   *
   * @param target - the layer
   * @returns a signal; the same one for the same layer
   */
  abstract entries(target: PortalTarget): Signal<readonly PortalEntry[]>;

  /**
   * Adds a template to a layer.
   *
   * @param target - the layer
   * @param entry - the template and its injector
   */
  abstract add(target: PortalTarget, entry: PortalEntry): Unregister;
}
