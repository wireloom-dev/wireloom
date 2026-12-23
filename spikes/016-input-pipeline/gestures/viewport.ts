import type { FlowGesture, GestureContext, PointerSample, Point, WheelSample } from '../input/types';

export class Pinch implements FlowGesture {
  readonly name = 'pinch';
  readonly priority = 60;
  readonly alongside = [] as const;

  recognize(second: PointerSample, { flow, pointers }: GestureContext) {
    const touches = pointers.filter((p) => p.pointerType === 'touch');
    const first = touches.find((p) => p.pointerId !== second.pointerId);
    if (second.pointerType !== 'touch' || touches.length !== 2 || !first) return null;
    if (!flow.options().zoomOnPinch || second.target.boundaries.has('nopan')) return null;
    return {
      adopt: [first.pointerId],
      start: () => {
        const at = new Map<number, Point>([
          [first.pointerId, first.container],
          [second.pointerId, second.container],
        ]);
        const measure = () => {
          const [a, b] = [...at.values()] as [Point, Point];
          return { distance: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        };
        const start = measure();
        const zoom = flow.viewport().zoom;
        const anchor = flow.toFlow(start.middle);
        return {
          move: (s: PointerSample) => {
            at.set(s.pointerId, s.container);
            const now = measure();
            flow.zoomTo(zoom * (now.distance / (start.distance || 1)), anchor, now.middle);
          },
          end: () => undefined,
          cancel: () => undefined,
        };
      },
    };
  }
}

/** Just enough wheel to prove the coexistence rule. The model of WP-015 replaces it. */
export class Wheel implements FlowGesture {
  readonly name = 'wheel';
  readonly priority = 1;
  readonly alongside = '*' as const;

  wheel(sample: WheelSample, { flow }: GestureContext): boolean {
    const options = flow.options();
    const { ctrl } = sample.modifiers;
    if (sample.target.boundaries.has('nowheel')) return false;
    if (options.panOnScroll && !ctrl) {
      if (sample.target.boundaries.has('nopan')) return false;
      sample.preventDefault();
      flow.panBy(-sample.deltaX * 0.5, -sample.deltaY * 0.5);
      return true;
    }
    if (!options.zoomOnScroll && !(ctrl && options.zoomOnPinch)) return false;
    sample.preventDefault();
    const delta = -sample.deltaY * (sample.deltaMode === 1 ? 0.05 : sample.deltaMode ? 1 : 0.002) * (ctrl ? 10 : 1);
    flow.zoomTo(flow.viewport().zoom * 2 ** delta, flow.toFlow(sample.container), sample.container);
    return true;
  }
}
