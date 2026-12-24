import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { InputPipeline } from '@wireloom/primitives';

/** The edge whose reconnect anchor is under the pointer. One for all edges, so that an edge needs no handler of its own. */
@Injectable()
export class ReconnectHover {
  /** The id, or `undefined`. */
  readonly edgeId = signal<string | undefined>(undefined);

  constructor() {
    const input = inject(InputPipeline);
    const destroyRef = inject(DestroyRef);
    for (const type of ['enter', 'leave'] as const) {
      const stop = input.onTarget('reconnect-anchor', type, ({ part }) => {
        this.edgeId.set(type === 'enter' && part.kind === 'reconnect-anchor' ? part.edgeId : undefined);
      });
      destroyRef.onDestroy(stop);
    }
  }
}
