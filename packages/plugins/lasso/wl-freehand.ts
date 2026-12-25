import { DestroyRef, Directive, booleanAttribute, inject, input, numberAttribute, untracked } from '@angular/core';
import { provideNodeTypes } from '@wireloom/core';
import {
  ID_FACTORY,
  gesturePriorities,
  injectFlowRuntime,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
} from '@wireloom/primitives';
import { injectPreview } from './drawn-line';
import { freehandNodeTypes } from './freehand-node';
import { pathThrough, simplify } from './geometry';
import { freehandType, strokeNode } from './stroke';
import { alongside, registerTool, yieldsTo } from './tool';

/** The parts a pen draws over. Handles, resize controls and panels keep their presses. */
const paper: ReadonlySet<string> = new Set(['pane', 'root', 'node', 'edge', 'nodes-selection']);

/**
 * Freehand annotations. While it is on, a drag draws a stroke, over nodes and edges too, and the stroke becomes a
 * node of the type `freehand` in one step: it is saved, moved, deleted and undone like any node. The directive brings
 * the look of the type.
 *
 * A click draws nothing. Fields and buttons behind `nodrag`, handles and panels keep their presses, and so do the
 * selection key and the pan key.
 *
 * @example
 * ```html
 * <wire-loom [wlFreehand]="drawing()" freehandColor="#d33" [(nodes)]="nodes" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlFreehand], [wlFlow][wlFreehand], wl-flow-provider[wlFreehand]',
  providers: [provideNodeTypes(freehandNodeTypes)],
})
export class WlFreehand {
  /**
   * Whether the pen is in the hand.
   *
   * @default true
   */
  readonly wlFreehand = input(true, { transform: booleanAttribute });

  /**
   * The colour of the next stroke.
   *
   * @default 'currentColor'
   */
  readonly freehandColor = input('currentColor');

  /**
   * The width of the next stroke, in flow coordinates.
   *
   * @default 3
   */
  readonly freehandWidth = input(3, { transform: numberAttribute });

  private readonly runtime = injectFlowRuntime();
  private readonly idFactory = inject(ID_FACTORY, { optional: true });
  private readonly preview = injectPreview();
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const gesture: FlowGesture = {
      name: freehandType,
      // Before everything a press on a node or on the canvas could start, but behind the pinch.
      priority: gesturePriorities.reconnect + 1,
      alongside,
      yieldsTo: yieldsTo(freehandType),
      recognize: (sample: PointerSample): GestureClaim | null =>
        untracked(() =>
          this.takes(sample) ? { threshold: { distance: 1 }, start: (crossed) => this.draw(sample, crossed) } : null,
        ),
    };
    registerTool(() => (this.wlFreehand() ? gesture : null));
  }

  private takes({ button, isPrimary, target }: PointerSample): boolean {
    const { kind } = target.part;
    const { keymap } = this.runtime;
    const onCanvas = kind === 'pane' || kind === 'root';
    return (
      button === 0 &&
      isPrimary &&
      paper.has(kind) &&
      !target.editable &&
      // A draggable node is behind `nopan`; beside a node that boundary is a toolbar or the like.
      !target.boundaries.has(onCanvas ? 'nopan' : 'nodrag') &&
      !keymap.isActive('selection')() &&
      !keymap.isActive('pan')()
    );
  }

  private draw(from: PointerSample, crossed: PointerSample): GestureSession {
    const points = [from.flow, crossed.flow];
    const color = untracked(this.freehandColor);
    const width = Math.max(0.1, untracked(this.freehandWidth) || 3);
    const zoom = untracked(this.runtime.viewport.viewport).zoom;
    const line = this.preview({ kind: 'wl-freehand-preview', stroke: color, width });
    line.draw(pathThrough(points));
    return {
      move: ({ flow }) => {
        points.push(flow);
        line.draw(pathThrough(points));
      },
      end: (sample) => {
        points.push(sample.flow);
        line.remove();
        // Half a pixel of the screen cannot be seen.
        this.add(simplify(points, 0.5 / zoom), color, width);
      },
      cancel: () => {
        if (!this.destroyRef.destroyed) line.remove();
      },
    };
  }

  private add(points: Parameters<typeof strokeNode>[1], color: string, width: number): void {
    const { nodes, transactions } = this.runtime;
    const draft = strokeNode('', points, color, width);
    let id = this.idFactory?.('node', draft);
    while (id === undefined || nodes.node(id)) id = `${freehandType}-${Math.random().toString(36).slice(2, 10)}`;
    transactions.commit(
      { nodeChanges: [{ id, type: 'add', item: { ...draft, id } }] },
      { origin: 'user', gesture: freehandType, label: freehandType },
    );
  }
}
