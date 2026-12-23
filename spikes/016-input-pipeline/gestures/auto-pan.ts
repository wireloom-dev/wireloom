import type { FlowModel } from '../flow/model';
import type { FlowClock } from '../input/clock';
import { autoPan } from '../input/math';
import type { Point } from '../input/types';

/** Pans while the pointer rests near an edge; `apply` re-runs the gesture at the new viewport. */
export function autoPanner(flow: FlowModel, clock: FlowClock, apply: (at: Point) => void) {
  let at: Point = { x: 0, y: 0 };
  let stop: (() => void) | null = null;
  let stopped = false;
  const tick = () => {
    const pan = autoPan(at, flow.size(), flow.options().autoPanSpeed);
    if (pan.x || pan.y) {
      flow.panBy(pan.x, pan.y);
      apply(at);
    }
    if (!stopped) stop = clock.frame(tick);
  };
  return {
    move(next: Point) {
      at = next;
      if (!stop && !stopped) stop = clock.frame(tick);
    },
    stop() {
      stopped = true;
      stop?.();
    },
  };
}
