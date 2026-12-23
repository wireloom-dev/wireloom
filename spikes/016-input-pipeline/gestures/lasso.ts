/** Written as a third party would: it imports the contracts only, plus one geometry helper. */
import { NODE_HEIGHT, NODE_WIDTH } from '../flow/model';
import { inPolygon } from '../input/math';
import type { FlowGesture, GestureContext, PointerSample } from '../input/types';

/** Alt and drag with a mouse, or hold for 300 ms with touch or pen, then draw around nodes. */
export class Lasso implements FlowGesture {
  readonly name = 'lasso';
  readonly priority = 45;
  readonly alongside = [] as const;

  recognize(down: PointerSample, { flow }: GestureContext) {
    const mouse = down.pointerType === 'mouse';
    if (down.target.part.kind !== 'pane' || down.button !== 0 || (mouse && !down.modifiers.alt)) return null;
    return {
      // No larger than the threshold of a claim it outranks, or the pan starts first.
      threshold: mouse ? { distance: flow.options().paneClickDistance } : { duration: 300 },
      start: () => {
        flow.lasso.set([down.flow]);
        const move = (s: PointerSample) => {
          flow.lasso.update((points) => [...points, s.flow]);
          const inside = flow
            .nodes()
            .filter((n) => !n.hidden && inPolygon({ x: n.position.x + NODE_WIDTH / 2, y: n.position.y + NODE_HEIGHT / 2 }, flow.lasso()));
          flow.selectOnly(new Set(inside.map((n) => n.id)));
        };
        return { move, end: () => flow.lasso.set([]), cancel: () => flow.lasso.set([]) };
      },
    };
  }
}
