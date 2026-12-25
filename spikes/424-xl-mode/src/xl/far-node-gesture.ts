import { inject, untracked } from '@angular/core';
import {
  gesturePriorities,
  injectFlowRuntime,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
} from '@wireloom/primitives';
import { XlStore } from './xl-store';

/** A press on a node that is only a picture: it selects and drags it as a press on a real one does. */
export class FarNodeGesture implements FlowGesture {
  readonly name = 'xl-node';
  readonly priority = gesturePriorities['node-drag'];
  readonly yieldsTo = ['pinch'];
  private readonly store = inject(XlStore);
  private readonly keymap = injectFlowRuntime().keymap;
  private readonly isMarquee = this.keymap.isActive('selection');
  private readonly isAdding = this.keymap.isActive('multi-selection');

  recognize({ button, target, flow }: PointerSample): GestureClaim | null {
    if (button !== 0 || target.part.kind !== 'pane' || untracked(this.isMarquee)) return null;
    const node = this.store.nodeAt(flow);
    if (node === undefined) return null;
    const select = (): void => {
      if (!this.store.isSelected(node)) void this.store.select([node], untracked(this.isAdding));
    };
    return {
      threshold: { distance: 1 },
      click: select,
      start: () => {
        select();
        return this.session(flow);
      },
    };
  }

  private session(from: { readonly x: number; readonly y: number }): GestureSession {
    const { drag } = this.store;
    // The offset of a drag that is not in the document yet stays.
    const start = untracked(drag);
    return {
      move: ({ flow }) => {
        drag.set({ x: start.x + flow.x - from.x, y: start.y + flow.y - from.y });
      },
      end: () => {
        void this.store.drop();
      },
      cancel: () => {
        drag.set({ x: 0, y: 0 });
      },
    };
  }
}
