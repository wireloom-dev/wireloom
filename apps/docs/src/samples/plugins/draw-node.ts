import { DestroyRef, Directive, InjectionToken, booleanAttribute, effect, inject, input } from '@angular/core';
import {
  gesturePriorities,
  injectFlowRuntime,
  type FlowGesture,
  type GestureClaim,
  type PointerSample,
} from '@wireloom/core';

/** A drag on the empty canvas draws a node of that size. */
class DrawNode implements FlowGesture {
  readonly name = 'draw-node';
  // Asked before the marquee and before the pan of the canvas.
  readonly priority = gesturePriorities.marquee + 1;
  private readonly runtime = injectFlowRuntime();

  recognize({ target, button, flow: from }: PointerSample): GestureClaim | null {
    if (target.part.kind !== 'pane' || button !== 0) return null;
    return {
      threshold: { distance: 4 },
      start: () => {
        const id = crypto.randomUUID();
        const live = this.runtime.transactions.begin({ gesture: this.name, label: 'draw a node' });
        live.update({ nodeChanges: [{ id, type: 'add', item: { id, position: from, data: {}, width: 1, height: 1 } }] });
        return {
          move: ({ flow }) => {
            const dimensions = { width: Math.max(1, flow.x - from.x), height: Math.max(1, flow.y - from.y) };
            live.update({ nodeChanges: [{ id, type: 'dimensions', dimensions, setAttributes: true }] });
          },
          end: () => {
            live.commit();
          },
          // Escape, a second finger, a lost pointer: nothing may stay behind.
          cancel: () => {
            live.rollback();
          },
        };
      },
    };
  }
}

const DRAW_NODE = new InjectionToken<FlowGesture>('draw node');

/** Draws nodes while it is on. */
@Directive({
  selector: 'wire-loom[appDrawNodes], [wlFlow][appDrawNodes]',
  // Made by an injector, so the gesture can use `inject` functions.
  providers: [{ provide: DRAW_NODE, useFactory: () => new DrawNode() }],
})
export class DrawNodes {
  readonly appDrawNodes = input(true, { transform: booleanAttribute });

  constructor() {
    const { input: pipeline } = injectFlowRuntime();
    const gesture = inject(DRAW_NODE);
    let stop: (() => void) | undefined;
    effect(() => {
      stop?.();
      stop = this.appDrawNodes() ? pipeline.addGesture(gesture) : undefined;
    });
    inject(DestroyRef).onDestroy(() => stop?.());
  }
}
