import { inject, untracked } from '@angular/core';
import { ElementRegistry } from '../contracts';
import { gesturePriorities, type FlowGesture, type GestureClaim, type PointerSample } from '../types';
import { Drag } from './drag';
import { DragFlow } from './drag-flow';
import { hasDragHandle } from './drag-handles';

/** Makes the drags of a flow, for a node and for the box around the selected nodes. */
export class Drags {
  private readonly flow = inject(DragFlow);
  private readonly elements = inject(ElementRegistry);
  private latest: readonly Drag[] = [];

  /** Whether a press on a node may drag it. Changes nothing. */
  accepts(nodeId: string, { target }: PointerSample): boolean {
    if (!this.flow.isDraggable(nodeId)) return false;
    // Another finger has it already.
    if (this.latest.some((drag) => drag.moves(nodeId))) return false;
    return untracked(() => {
      const selector = this.flow.nodes.node(nodeId)?.dragHandle;
      if (target.inDragHandle) return true;
      if (!selector) return !hasDragHandle(this.elements, nodeId);
      // eslint-disable-next-line wl/no-dom-behaviour -- the question of the element registry, made for this selector
      return target.matches(selector);
    });
  }

  claim(gesture: string, nodeId: string | null, down: PointerSample): GestureClaim {
    const distance = this.flow.threshold();
    const start = (crossed: PointerSample): Drag => {
      // As upstream, the nodes keep their distance to where the drag begins: without a threshold, the press.
      const sample = distance === 0 ? down : crossed;
      const running = this.latest.filter((other) => other.isActive());
      const drag = new Drag(this.flow, { gesture, nodeId, down, sample, beside: running.length > 0 });
      this.latest = [...running, drag];
      return drag;
    };
    return {
      threshold: { distance },
      start,
      // Upstream tells of the drag at the press when there is no threshold. That would take the click from the
      // buttons in the node here, so it is told at the first move, or as a whole when the press is over.
      ...(distance === 0 && {
        click: (sample: PointerSample) => {
          start(sample).end(sample);
        },
      }),
    };
  }
}

/** Dragging a node moves it, and the selection with it. One gesture serves every node. */
export class NodeDrag implements FlowGesture {
  readonly name = 'node-drag';
  readonly priority = gesturePriorities['node-drag'];
  // Another finger may drag another node.
  readonly alongside = ['wheel-zoom', 'wheel-pan', 'node-drag'];
  readonly yieldsTo = ['pinch'];
  private readonly drags = inject(Drags);

  recognize(down: PointerSample): GestureClaim | null {
    const { owner } = down.target;
    return owner?.kind === 'node' && this.drags.accepts(owner.id, down)
      ? this.drags.claim(this.name, owner.id, down)
      : null;
  }
}

/** Dragging the box around the selected nodes moves all of them. */
export class SelectionDrag implements FlowGesture {
  readonly name = 'selection-drag';
  readonly priority = gesturePriorities['selection-drag'];
  readonly alongside = ['wheel-zoom', 'wheel-pan'];
  readonly yieldsTo = ['pinch'];
  private readonly drags = inject(Drags);

  recognize(down: PointerSample): GestureClaim | null {
    return down.target.part.kind === 'nodes-selection' ? this.drags.claim(this.name, null, down) : null;
  }
}
