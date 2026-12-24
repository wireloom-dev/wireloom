import { DestroyRef, Directive, Injector, TemplateRef, inject, input, type OnChanges } from '@angular/core';
import { PortalRegistry, type PortalEntry } from '../contracts';
import type { PortalTarget, Unregister } from '../types';

/**
 * Renders its template in another layer of the flow. The template keeps the injector of the place
 * it is written in, so a portal inside a node still knows that node.
 *
 * Content of a layer is in the order in which it was declared first; use `z-index` to put something
 * on top. For hydration, the first render has to declare the same portals on the server and in the
 * browser: declare what only the browser shows after the first render.
 *
 * Content is HTML. In a component drawn inside an SVG element, such as a custom edge, write the
 * portal at the top level of the template and not inside an `svg:` element.
 *
 * Not supported: `@defer` with a `hydrate` trigger between the flow and a portal, for example inside
 * a custom node. The content disappears when the application is stable and returns when the block
 * hydrates. Around the whole flow such a block is fine.
 *
 * @example
 * ```html
 * <div *wlPortal="'viewport-front'">Above the nodes, moves with them</div>
 * ```
 */
@Directive({ selector: '[wlPortal]' })
export class WlPortal implements OnChanges {
  private readonly registry = inject(PortalRegistry);
  private readonly entry: PortalEntry = {
    template: inject<TemplateRef<unknown>>(TemplateRef),
    injector: inject(Injector),
  };
  private remove: Unregister | undefined;

  /** The layer. */
  readonly wlPortal = input.required<PortalTarget>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.remove?.());
  }

  /** Registers in the first update of the declaring view, so the first render has it on the server too. */
  ngOnChanges(): void {
    this.remove?.();
    this.remove = this.registry.add(this.wlPortal(), this.entry);
  }
}
