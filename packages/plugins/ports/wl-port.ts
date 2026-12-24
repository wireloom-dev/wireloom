import { Directive, ElementRef, Renderer2, computed, effect, inject, input, numberAttribute } from '@angular/core';
import type { HandleRef } from '@wireloom/kernel';
import { WlHandle, injectNodeId } from '@wireloom/primitives';
import { injectPortRegistry } from './port-registry';
import type { Port } from './types';

/**
 * Gives a handle a type and, with `portMax`, a maximum of connections. The rules are in `wlPorts` on the flow.
 *
 * It writes attributes for your stylesheet, which nothing in the library reads:
 *
 * | Attribute | When |
 * |---|---|
 * | `data-wl-port="number"` | always, with the name of the type |
 * | `data-wl-port-full` | the port has as many edges as it takes |
 * | `data-wl-port-fits="true"`, `"false"` | while a connection is made: whether it could end here |
 *
 * @example
 * ```html
 * <wl-handle type="target" position="left" wlPort="number" [portMax]="1" />
 * ```
 */
@Directive({ selector: 'wl-handle[wlPort], [wlHandle][wlPort]', exportAs: 'wlPort' })
export class WlPort {
  /** The name of the type. */
  readonly wlPort = input.required<string>();

  /**
   * How many edges the port takes.
   *
   * @default any number
   */
  readonly portMax = input(undefined, {
    transform: (max: number | string | undefined) => (max === undefined ? undefined : numberAttribute(max)),
  });

  private readonly handle = inject(WlHandle);
  private readonly nodeId = injectNodeId();
  private readonly registry = injectPortRegistry();
  private readonly ref = computed<HandleRef>(() => ({
    nodeId: this.nodeId(),
    handleId: this.handle.id(),
    type: this.handle.type(),
  }));

  /** Whether the port has as many edges as it takes. */
  readonly full = computed(() => this.registry.rules()?.isFull(this.ref()) ?? false);
  /** Whether the connection the user is making could end here. `null` when there is none, or it starts here. */
  readonly fits = computed(() => this.registry.rules()?.fits(this.ref()) ?? null);

  constructor() {
    const port = computed<Port>(() => ({ type: this.wlPort(), max: this.portMax() }));
    effect((onCleanup) => {
      onCleanup(this.registry.add(this.ref(), port));
    });

    const { nativeElement: element } = inject<ElementRef<Element>>(ElementRef);
    const renderer = inject(Renderer2);
    // An effect: `host` bindings would run the view of every node when a connection comes and goes.
    effect(() => {
      const attributes = {
        'data-wl-port': this.wlPort(),
        'data-wl-port-full': this.full() ? '' : null,
        'data-wl-port-fits': this.fits()?.toString() ?? null,
      };
      for (const [name, value] of Object.entries(attributes)) {
        if (value === null) renderer.removeAttribute(element, name);
        else renderer.setAttribute(element, name, value);
      }
    });
  }
}
