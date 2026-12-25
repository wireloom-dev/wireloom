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
 * no viewport, and it is a click when it comes up on the same edge. With the selection key a drag draws a rectangle
 * from anywhere, and only a press that does not move is a click.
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

  recognize({ button, flow, target: { part } }: PointerSample): GestureClaim | null {
    if (button !== 0) return null;
    const isOwn = part.kind === 'edge' && untracked(this.cursor.flow.drawn).has(part.id);
    if (part.kind !== 'pane' && !isOwn) return null;
    const id = this.cursor.flow.edgeAt(flow);
    // On its own element everything works by itself.
    if (id === undefined || (part.kind === 'edge' && part.id === id)) return null;
    const click = (sample: PointerSample): boolean => this.cursor.click(id, sample);
    // Whether the edge has its element already depends on when the last frame was. It must make no difference.
    if (untracked(this.selectionKey)) return { click };
    return {
      start: () => {
        // A finger does not point at anything before it presses.
        this.cursor.pointed.set(id);
        return { move: () => undefined, end: click, cancel: () => undefined };
      },
    };
  }
}
