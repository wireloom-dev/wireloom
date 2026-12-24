import { Injectable, computed, inject, signal } from '@angular/core';
import {
  gesturePriorities,
  injectFlow,
  injectInternalNodes,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
  type XYPosition,
} from '@wireloom/core';

/** Whether the lasso is chosen, and the line drawn with it, in flow coordinates. */
@Injectable()
export class Lasso {
  readonly on = signal(true);
  readonly line = signal<readonly XYPosition[]>([]);
  readonly points = computed(() =>
    this.line()
      .map(({ x, y }) => `${String(x)},${String(y)}`)
      .join(' '),
  );
}

/** Whether a point is inside a closed line: a ray from it crosses the line an odd number of times. */
function inside({ x, y }: XYPosition, line: readonly XYPosition[]): boolean {
  let odd = false;
  line.forEach((a, index) => {
    const b = line[(index + 1) % line.length] ?? a;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  });
  return odd;
}

/**
 * A gesture of the application: a drag on the pane draws a line, and the nodes whose centre it goes around are
 * selected. The pipeline makes it in the injection context of the flow.
 */
export class LassoGesture implements FlowGesture {
  readonly name = 'lasso';
  // Before the selection box and the panning of the pane.
  readonly priority = gesturePriorities.marquee + 5;

  private readonly lasso = inject(Lasso);
  private readonly flow = injectFlow();
  private readonly nodes = injectInternalNodes();

  recognize(sample: PointerSample): GestureClaim | null {
    if (!this.lasso.on() || sample.button !== 0 || sample.target.part.kind !== 'pane') return null;
    return { threshold: { distance: 1 }, start: (moved) => this.draw(sample.flow, moved) };
  }

  private draw(from: XYPosition, sample: PointerSample): GestureSession {
    const { line } = this.lasso;
    line.set([from, sample.flow]);
    return {
      move: ({ flow }) => {
        line.update((points) => [...points, flow]);
      },
      end: () => {
        const around = this.nodes().filter(({ internals, measured }) => {
          const { x, y } = internals.positionAbsolute;
          return inside({ x: x + (measured.width ?? 0) / 2, y: y + (measured.height ?? 0) / 2 }, line());
        });
        void this.flow.commands.execute('selection.set', { nodes: around.map(({ id }) => id) });
        line.set([]);
      },
      cancel: () => {
        line.set([]);
      },
    };
  }
}
