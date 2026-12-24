import { untracked, type Signal } from '@angular/core';
import {
  gesturePriorities,
  type FlowGesture,
  type GestureClaim,
  type Keymap,
  type PointerSample,
} from '@wireloom/primitives';
import type { EdgeCursor } from './edge-cursor';

/**
 * A press on an edge of the canvas that has no element yet: a finger does not hover before it presses, and a pointer
 * may arrive and press in one frame, while the edge it came from still has its element. As on an edge in SVG it moves
 * no viewport, and it is a click when it comes up on the same edge.
 */
export class EdgePress implements FlowGesture {
  readonly name = 'canvas-edge';
  /** Before everything that starts on the pane, and after a connection. */
  readonly priority = gesturePriorities.connect - 5;
  readonly yieldsTo = ['pinch'];
  private readonly selectionKey: Signal<boolean>;

  /**
   * @param cursor - what is under the pointer
   * @param keymap - the keys of the flow
   */
  constructor(
    private readonly cursor: EdgeCursor,
    keymap: Keymap,
  ) {
    this.selectionKey = keymap.isActive('selection');
  }

  recognize({ button, flow, target }: PointerSample): GestureClaim | null {
    // With the key a rectangle is drawn from anywhere.
    if (button !== 0 || untracked(this.selectionKey)) return null;
    const { part } = target;
    const isOwn = part.kind === 'edge' && untracked(this.cursor.flow.drawn).has(part.id);
    if (part.kind !== 'pane' && !isOwn) return null;
    const id = this.cursor.flow.edgeAt(flow);
    // On its own element everything works by itself.
    if (id === undefined || (part.kind === 'edge' && part.id === id)) return null;
    return {
      start: () => {
        // A finger does not point at anything before it presses.
        this.cursor.pointed.set(id);
        return {
          move: () => undefined,
          end: (sample) => {
            if (this.cursor.flow.edgeAt(sample.flow) === id) this.cursor.click(id, sample.event);
          },
          cancel: () => undefined,
        };
      },
    };
  }
}
