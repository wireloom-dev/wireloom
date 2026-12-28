import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, Injector, TemplateRef, inject, input, type OnChanges } from '@angular/core';
import { PortalRegistry, type PortalEntry } from '../contracts';
import type { PortalTarget, Unregister } from '../types';
import { onServer } from '../utils/is-browser';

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
 * a custom node. The content disappears when the application is stable, and the block may then fail to
 * hydrate. Put the block inside the content of the portal, or around the whole flow.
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
    // Projected content that is shown in another place is found again by a path from `<body>`, for example "the
    // third child, its first child". Angular writes these paths on the server and afterwards adds a script behind
    // `#ng-event-dispatch-contract`, or removes that one, in front of the application: each path is wrong by one
    // and the page does not hydrate (NG0502). In an element of its own the script is still the first to run, so
    // no click is lost while the HTML arrives, and what Angular does next to it changes no path outside.
    // See docs/architecture/angular-issue-projected-content.md.
    onServer(() => {
      const document = inject(DOCUMENT);
      /* eslint-disable wl/no-dom-behaviour, no-restricted-syntax --
         A script of Angular in the document of the server. It is no part of the flow, and nothing hydrates it. */
      const script = document.getElementById('ng-event-dispatch-contract');
      if (script?.parentNode === document.body) {
        const frame = document.createElement('div');
        frame.hidden = true;
        script.replaceWith(frame);
        frame.appendChild(script);
      }
      /* eslint-enable wl/no-dom-behaviour, no-restricted-syntax */
    });
  }

  /** Registers in the first update of the declaring view, so the first render has it on the server too. */
  ngOnChanges(): void {
    this.remove?.();
    this.remove = this.registry.add(this.wlPortal(), this.entry);
  }
}
