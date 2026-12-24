import { inject } from '@angular/core';
import {
  gesturePriorities,
  type FlowGesture,
  type GestureClaim,
  type GestureContext,
  type GestureSession,
  type PointerSample,
  type TargetEvent,
  type WheelSample,
} from '../types';
import { noop } from '../utils/noop';
import { PanZoom } from './pan-zoom';

/**
 * The fingers that are down beside this one and may take part in a pinch: not the ones in an area that
 * does not move the viewport. A node has that boundary because it can be dragged, and gives its drag up.
 */
const otherFingers = (sample: PointerSample, { pointers }: GestureContext): PointerSample[] =>
  sample.pointerType === 'touch'
    ? pointers.filter(
        ({ pointerId, pointerType, target }) =>
          pointerId !== sample.pointerId &&
          pointerType === 'touch' &&
          (!target.boundaries.has('nopan') || target.owner?.kind === 'node'),
      )
    : [];

/** Dragging the canvas moves it. A second finger makes it a pinch, which goes on with the same session. */
export class PanePan implements FlowGesture {
  readonly name = 'pane-pan';
  readonly priority = gesturePriorities['pane-pan'];
  readonly alongside = ['wheel-zoom', 'wheel-pan'];
  readonly yieldsTo = ['pinch'];
  private readonly panZoom = inject(PanZoom);

  recognize(down: PointerSample, context: GestureContext): GestureClaim | null {
    const { panZoom } = this;
    if (otherFingers(down, context).length > 0 || !panZoom.accepts(down)) return null;
    const { lastTurn } = panZoom;
    const press = (): void => {
      // The wheel can turn while the press waits for its threshold. It has taken hold of the canvas then, and
      // the press goes on from there.
      const turn = panZoom.lastTurn;
      panZoom.press(turn && turn !== lastTurn ? { ...down, container: turn.container } : down);
    };
    return {
      threshold: { distance: panZoom.threshold() },
      start: () => {
        // The sample that crossed the threshold follows as a move.
        press();
        return {
          move: (sample) => {
            panZoom.move(sample);
          },
          end: (sample) => {
            panZoom.lift(sample);
          },
          cancel: () => {
            panZoom.cancel();
          },
          yield: noop,
        };
      },
      // It ends a transition, may be the second of two taps, and asks for a menu with the right button.
      click: (sample) => {
        press();
        panZoom.lift(sample);
      },
    };
  }
}

/** Two fingers zoom around the point between them, and move the canvas with it. */
export class Pinch implements FlowGesture {
  readonly name = 'pinch';
  readonly priority = gesturePriorities.pinch;
  // A finger that was lifted and put down again.
  readonly yieldsTo = ['pinch'];
  private readonly panZoom = inject(PanZoom);

  recognize(second: PointerSample, context: GestureContext): GestureClaim | null {
    const { panZoom } = this;
    const [first, ...more] = otherFingers(second, context);
    if (!first || more.length > 0 || !panZoom.pinches(second)) return null;
    return {
      adopt: [first.pointerId],
      start: () => {
        // The first finger may have waited for its threshold, or dragged a node.
        if (!panZoom.holds(first.pointerId)) panZoom.press(first, second.target);
        panZoom.press(second);
        return this.session();
      },
    };
  }

  private session(): GestureSession {
    const { panZoom } = this;
    return {
      move: (sample) => {
        // The finger that stays goes on moving the canvas.
        if (sample.type === 'up') panZoom.lift(sample);
        else panZoom.move(sample);
      },
      end: (sample) => {
        panZoom.lift(sample);
      },
      cancel: () => {
        panZoom.cancel();
      },
      yield: noop,
    };
  }
}

/** The wheel moves the canvas, with `panOnScroll` or the pan key. */
export class WheelPan implements FlowGesture {
  readonly name = 'wheel-pan';
  readonly priority = gesturePriorities['wheel-pan'];
  private readonly panZoom = inject(PanZoom);

  wheel(sample: WheelSample): boolean {
    return this.panZoom.wheelPans() && this.panZoom.wheel(sample);
  }
}

/** The wheel zooms around the pointer. */
export class WheelZoom implements FlowGesture {
  readonly name = 'wheel-zoom';
  readonly priority = gesturePriorities['wheel-zoom'];
  private readonly panZoom = inject(PanZoom);

  wheel(sample: WheelSample): boolean {
    return !this.panZoom.wheelPans() && this.panZoom.wheel(sample);
  }
}

/** A double click zooms in around the pointer, and out with the shift key. */
export class DoubleClickZoom implements FlowGesture {
  readonly name = 'double-click-zoom';
  readonly priority = gesturePriorities['double-click-zoom'];
  private readonly panZoom = inject(PanZoom);

  doubleClick(event: TargetEvent): boolean {
    return this.panZoom.doubleClick(event);
  }
}
