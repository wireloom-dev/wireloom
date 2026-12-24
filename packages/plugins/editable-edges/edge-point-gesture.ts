import { DestroyRef, inject, untracked } from '@angular/core';
import type { XYPosition } from '@wireloom/kernel';
import {
  gesturePriorities,
  injectFlowRuntime,
  type FlowGesture,
  type GestureClaim,
  type GestureContext,
  type GestureSession,
  type PointerSample,
  type TargetEvent,
} from '@wireloom/primitives';
import { gestureName, type EdgePoints } from './edge-points';
import { insertPoint, movePoint } from './points';
import { nameOf, slotOf, type EdgeSlot } from './slots';

const nothing: GestureSession = { move: () => undefined, end: () => undefined, cancel: () => undefined };

/** A second pointer ends the drag of a point, also where the flow does not pinch. It takes both and does nothing. */
const abort: FlowGesture = {
  name: `${gestureName}-abort`,
  priority: gesturePriorities.pinch - 1,
  recognize({ pointerId }: PointerSample, { running }: GestureContext): GestureClaim | null {
    const drag = running.find(({ name }) => name === gestureName);
    return drag && !drag.pointers.includes(pointerId) ? { adopt: drag.pointers, start: () => nothing } : null;
  },
};

/**
 * What a pointer does with control points. A drag moves one, or adds one and moves it on; a click on a place between
 * two adds one there; a double click on the line adds one, and on a control point removes it.
 */
class EdgePointGesture implements FlowGesture {
  readonly name = gestureName;
  // The controls lie above the ends of the edge, and what lies on top is what was meant.
  readonly priority = gesturePriorities.reconnect + 1;
  readonly alongside = ['wheel-zoom', 'wheel-pan'];
  readonly yieldsTo = ['pinch', abort.name];
  private readonly runtime = injectFlowRuntime();
  /** The names of the last two controls that were clicked. */
  private clicked: readonly (string | undefined)[] = [undefined, undefined];

  /** Takes back the drag that runs. It keeps its pointer, or the release would be a click on what is below. */
  giveUp: () => void = () => undefined;

  constructor(private readonly points: EdgePoints) {}

  recognize({ target, button, isPrimary, flow }: PointerSample): GestureClaim | null {
    const slot = slotOf(target.part);
    if (!slot || button !== 0 || !isPrimary || !untracked(() => this.points.editable(slot.edge))) return null;
    return {
      threshold: { distance: untracked(this.runtime.options.get('nodeDragThreshold')) },
      start: () => this.drag(slot, flow),
    };
  }

  doubleClick({ part, event }: TargetEvent): boolean {
    const slot = slotOf(part);
    if (slot) {
      // The first of two clicks between two points has made one, and the second is on it.
      if (slot.kind === 'point' && this.clicked.every((other) => other === nameOf(slot))) {
        this.points.remove(slot.edge, slot.index);
      }
      return true;
    }
    if (part.kind !== 'edge' || !untracked(() => this.points.editable(part.id))) return false;
    const at = { x: event.clientX, y: event.clientY };
    this.points.addNear(part.id, this.runtime.viewport.screenToFlowPosition(at, { snapToGrid: false }));
    return true;
  }

  /** Hears every click on a part of a plugin, the ones of the keyboard too. */
  click({ part }: TargetEvent): void {
    const slot = slotOf(part);
    if (!slot) return;
    this.clicked = [this.clicked.at(-1), nameOf(slot)];
    if (slot.kind === 'add') this.points.add(slot.edge, slot.index);
  }

  /** One transaction for the whole of it. */
  private drag({ edge: id, kind, index }: EdgeSlot, from: Readonly<XYPosition>): GestureSession {
    const { edges, transactions } = this.runtime;
    const start = untracked(() => edges.edge(id))?.pathOptions;
    const before = start?.points ?? [];
    const at =
      untracked(this.points.shown)?.slots.find((slot) => slot.kind === kind && slot.index === index)?.at ?? from;
    const live = transactions.begin({
      gesture: this.name,
      label: kind === 'add' ? 'add edge point' : 'move edge point',
    });
    /** Returns `false` when the edge has gone meanwhile, or may not be edited any more. */
    const put = ({ flow }: PointerSample): boolean => {
      const edge = untracked(() => this.points.editable(id));
      if (!edge) return false;
      // Where the point was grabbed is where it is held.
      const point = this.points.snap({ x: at.x + flow.x - from.x, y: at.y + flow.y - from.y });
      const isBack = kind === 'point' && point.x === at.x && point.y === at.y;
      const points = kind === 'add' ? insertPoint(before, index, point) : movePoint(before, index, point);
      // The very same options for a point that is back where it was, so that nothing is left to undo.
      live.update(isBack && start ? this.points.optionsChange(edge, start) : this.points.changes(edge, points));
      return true;
    };
    let isOver = false;
    this.giveUp = () => {
      isOver = true;
      live.rollback();
    };
    return {
      move: (sample) => {
        if (!isOver) put(sample);
      },
      end: (sample) => {
        if (isOver) return;
        if (!put(sample)) {
          live.rollback();
          return;
        }
        live.commit();
        this.points.refocus(id, { kind: 'point', index });
      },
      cancel: () => {
        live.rollback();
      },
    };
  }
}

/**
 * Registers the gesture for the flow around the caller, with what ends it early: Escape and a second pointer. Escape
 * on a control that is not dragged takes the focus back to the edge.
 *
 * @param points - the control points of the flow
 */
export function registerEdgePointGesture(points: EdgePoints): void {
  const { input, elements, interaction } = injectFlowRuntime();
  const gesture = new EdgePointGesture(points);
  const ends = [
    input.addGesture(gesture),
    input.addGesture(abort),
    input.onTarget('custom', 'click', (event) => {
      gesture.click(event);
    }),
    input.onKey((sample) => {
      if (!sample?.down || sample.key !== 'Escape') return;
      if (untracked(interaction.active).includes(gestureName)) {
        gesture.giveUp();
        return;
      }
      const slot = slotOf(sample.target?.part);
      if (slot) (elements.elementOf('edge', slot.edge) as SVGElement | null)?.focus();
    }),
  ];
  inject(DestroyRef).onDestroy(() => {
    for (const end of ends) end();
  });
}
