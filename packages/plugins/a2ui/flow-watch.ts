import { DestroyRef, Directive, inject, output } from '@angular/core';
import type { XYPosition } from '@wireloom/kernel';
import { injectFlowEvent, injectFlowRuntime, type Unregister } from '@wireloom/primitives';

/** A move that has ended. */
export interface MovedNodes {
  readonly places: ReadonlyMap<string, XYPosition>;
  /** Whether it was a key. The next one follows while it is held down. */
  readonly byKey: boolean;
}

/**
 * Tells where the user has put nodes: by dragging, or with the arrow keys, which no output of the flow reports. And it
 * waits by the clock of the flow.
 */
@Directive({ selector: 'wire-loom[wlA2uiWatch]' })
export class FlowWatch {
  private readonly runtime = injectFlowRuntime();
  private readonly waiting = new Map<string, Unregister>();

  /** The user has moved nodes. */
  readonly moved = output<MovedNodes>();

  constructor() {
    injectFlowEvent('transaction', ({ meta, nodeChanges }) => {
      if (meta.origin !== 'user') return;
      const places = new Map<string, XYPosition>();
      for (const change of nodeChanges) {
        const position = change.type === 'position' && change.position && this.runtime.nodes.node(change.id)?.position;
        if (position) places.set(change.id, { x: Math.round(position.x), y: Math.round(position.y) });
      }
      if (places.size > 0) this.moved.emit({ places, byKey: meta.gesture === undefined });
    });
    inject(DestroyRef).onDestroy(() => {
      for (const cancel of this.waiting.values()) cancel();
    });
  }

  /**
   * Runs something after a while, unless something else of its kind comes before that.
   *
   * @param kind - what it is about
   * @param delay - milliseconds
   * @param run - what to do
   * @returns takes it back
   */
  later(kind: string, delay: number, run: () => void): Unregister {
    this.waiting.get(kind)?.();
    const cancel = this.runtime.clock.timeout(run, delay);
    this.waiting.set(kind, cancel);
    return cancel;
  }
}
