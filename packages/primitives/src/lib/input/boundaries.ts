import { DestroyRef, Directive, ElementRef, booleanAttribute, inject, input, type Signal } from '@angular/core';
import { ElementRegistry } from '../contracts';
import type { InteractionBoundary } from '../types';

/** Makes the element of a directive a boundary for as long as the directive lives. */
function useBoundary(boundary: InteractionBoundary, enabled: Signal<boolean>): void {
  const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
  // Outside a flow the directive does nothing, so a component can carry it wherever it is used.
  const registry = inject(ElementRegistry, { optional: true });
  if (registry) inject(DestroyRef).onDestroy(registry.registerBoundary(element, boundary, enabled));
}

/** An area that does not drag its node, for buttons, sliders and text. */
@Directive({ selector: '[wlNoDrag]', exportAs: 'wlNoDrag' })
export class WlNoDrag {
  /**
   * Whether the boundary holds.
   *
   * @default true
   */
  readonly wlNoDrag = input(true, { transform: booleanAttribute });

  constructor() {
    useBoundary('nodrag', this.wlNoDrag);
  }
}

/** An area that does not move the viewport when it is dragged. */
@Directive({ selector: '[wlNoPan]', exportAs: 'wlNoPan' })
export class WlNoPan {
  /**
   * Whether the boundary holds.
   *
   * @default true
   */
  readonly wlNoPan = input(true, { transform: booleanAttribute });

  constructor() {
    useBoundary('nopan', this.wlNoPan);
  }
}

/** An area where the wheel scrolls its own content instead of zooming the flow. */
@Directive({ selector: '[wlNoWheel]', exportAs: 'wlNoWheel' })
export class WlNoWheel {
  /**
   * Whether the boundary holds.
   *
   * @default true
   */
  readonly wlNoWheel = input(true, { transform: booleanAttribute });

  constructor() {
    useBoundary('nowheel', this.wlNoWheel);
  }
}

/** An area whose key presses run no command of the flow. */
@Directive({ selector: '[wlNoKey]', exportAs: 'wlNoKey' })
export class WlNoKey {
  /**
   * Whether the boundary holds.
   *
   * @default true
   */
  readonly wlNoKey = input(true, { transform: booleanAttribute });

  constructor() {
    useBoundary('nokey', this.wlNoKey);
  }
}
