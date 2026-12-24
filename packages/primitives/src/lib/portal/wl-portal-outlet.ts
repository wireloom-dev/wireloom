import { NgTemplateOutlet } from '@angular/common';
import { Component, ViewEncapsulation, computed, inject, input } from '@angular/core';
import { PortalRegistry } from '../contracts';
import type { PortalTarget } from '../types';

/**
 * Where the templates of one layer are rendered, inside its own element. Each layer has one outlet.
 * `<wire-loom>` has all four; a headless flow places the ones it needs.
 *
 * @example
 * ```html
 * <div wlFlow>
 *   <div wlViewport>
 *     <div wlPortalOutlet="viewport-front"></div>
 *   </div>
 *   <div wlPortalOutlet="root"></div>
 * </div>
 * ```
 */
@Component({
  selector: '[wlPortalOutlet]',
  imports: [NgTemplateOutlet],
  template: `@for (entry of entries(); track entry) {
    <ng-container *ngTemplateOutlet="entry.template; injector: entry.injector" />
  }`,
  encapsulation: ViewEncapsulation.None,
})
export class WlPortalOutlet {
  private readonly registry = inject(PortalRegistry);

  /** The layer. */
  readonly wlPortalOutlet = input.required<PortalTarget>();

  /** What the layer shows, the oldest registration first. */
  protected readonly entries = computed(() => this.registry.entries(this.wlPortalOutlet())());
}
