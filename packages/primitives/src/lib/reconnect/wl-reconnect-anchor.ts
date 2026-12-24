import { DestroyRef, Directive, ElementRef, inject, input, model, untracked } from '@angular/core';
import type { HandleType } from '@wireloom/kernel';
import { ElementRegistry, FlowEvents } from '../contracts';
import { EDGE_CONTEXT } from '../tokens';
import type { NumberInput } from '../types';
import { toOptionalNumber } from '../utils/coerce';

/**
 * The area at one end of an edge that can be dragged to another handle, on any element inside `wlEdge`.
 *
 * An anchor works wherever the application puts one, also when the option `edgesReconnectable` is off.
 * Only an edge whose own `reconnectable` excludes the end does not move.
 *
 * @example
 * ```html
 * <svg:circle wlReconnectAnchor type="target" r="8" [attr.cx]="x()" [attr.cy]="y()" />
 * ```
 */
@Directive({
  selector: '[wlReconnectAnchor]',
  exportAs: 'wlReconnectAnchor',
  host: { class: 'wl-reconnect-anchor' },
})
export class WlReconnectAnchor {
  /** The end of the edge that moves. */
  readonly type = input.required<HandleType>();

  /** How many pixels the pointer moves before the end does. The option `connectionDragThreshold` by default. */
  readonly dragThreshold = input<number | undefined, NumberInput>(undefined, { transform: toOptionalNumber });

  /** Whether this end is being moved. Written by the gesture. */
  readonly reconnecting = model(false);

  constructor() {
    const edge = inject(EDGE_CONTEXT, { optional: true });
    if (!edge) throw new Error('wlReconnectAnchor must be used inside an edge.');
    const { nativeElement } = inject<ElementRef<Element>>(ElementRef);
    const events = inject(FlowEvents);
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(
      inject(ElementRegistry).register(nativeElement, () => {
        // The gesture reads the threshold from here.
        const part = { edgeId: edge.id(), type: this.type(), dragThreshold: this.dragThreshold() };
        return { kind: 'reconnect-anchor', ...part };
      }),
    );
    for (const name of ['reconnectStart', 'reconnectEnd'] as const) {
      const stop = events.on(name, (event) => {
        // The events name the end that stays.
        const isThis = event.edge.id === untracked(edge.id) && event.handleType !== untracked(this.type);
        if (isThis) this.reconnecting.set(name === 'reconnectStart');
      });
      destroyRef.onDestroy(stop);
    }
  }
}
