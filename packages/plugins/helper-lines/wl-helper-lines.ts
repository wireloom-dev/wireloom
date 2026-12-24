import {
  DestroyRef,
  Directive,
  Injector,
  ViewContainerRef,
  booleanAttribute,
  computed,
  inject,
  input,
  inputBinding,
  linkedSignal,
  numberAttribute,
  untracked,
} from '@angular/core';
import {
  getUnionOfRects,
  type DragModifier,
  type DragModifierContext,
  type KeyCode,
  type Rect,
  type TransactionChanges,
  type TransactionMeta,
  type XYPosition,
} from '@wireloom/kernel';
import { injectFlowRuntime, provideWireloom, withDragModifiers } from '@wireloom/primitives';
import { EPSILON, findGuides, findOffset, type Guide, type Scene } from './align';
import { HelperLinesView } from './helper-lines-view';
import { neighboursOf } from './neighbours';
import { snapResize } from './resize-box';
import { ResizeFrames, isBelow, type PlaceResized } from './resize-frames';

interface Placed {
  readonly id: string;
  readonly rect: Readonly<Rect>;
}

/** The last frame: what was around the box, and where its nodes are if nobody stops them on the way. */
interface Frame {
  readonly scene: Scene;
  readonly nodes: readonly Placed[];
}

const both = { start: true, end: true };

/** The modifier of every flow with the directive. It finds the directive of the flow it runs in. */
const snapDrag: DragModifier = (positions, context) => inject(WlHelperLines).drag(positions, context);

/**
 * Lines a node up with the nodes around it while it is dragged or resized: an edge or the centre that comes near
 * an edge or the centre of another node snaps to it, and so does a gap that comes near the gap beside it. Thin
 * guides show what is in line.
 *
 * Inside `<wl-flow-provider>`, put it on the provider.
 *
 * @example
 * ```html
 * <wire-loom wlHelperLines [helperLinesTolerance]="8" [(nodes)]="nodes" [(edges)]="edges" />
 * ```
 */
@Directive({
  selector: 'wire-loom[wlHelperLines], [wlFlow][wlHelperLines], wl-flow-provider[wlHelperLines]',
  exportAs: 'wlHelperLines',
  providers: [provideWireloom(withDragModifiers(snapDrag))],
})
export class WlHelperLines {
  /**
   * Whether nodes snap and guides are shown.
   *
   * @default true
   */
  readonly wlHelperLines = input(true, { transform: booleanAttribute });

  /**
   * How near an edge has to come to snap, in pixels of the screen. It feels the same at every zoom.
   *
   * @default 5
   */
  readonly helperLinesTolerance = input(5, { transform: numberAttribute });

  /**
   * How far away another node may be, in pixels of the screen.
   *
   * @default 400
   */
  readonly helperLinesReach = input(400, { transform: numberAttribute });

  /**
   * The key that switches it off as long as it is held, or `null` for none.
   *
   * @default 'Alt'
   */
  readonly helperLinesOffKey = input<KeyCode | null>('Alt');

  private readonly runtime = injectFlowRuntime();
  private readonly isOn = computed(
    // Both are read every time: a key is followed only from when somebody asks for it.
    () => !this.runtime.keymap.isPressed(this.helperLinesOffKey())() && this.wlHelperLines(),
  );
  private readonly isRunning = computed(() => {
    const { interaction } = this.runtime;
    return this.isOn() && (interaction.dragging() || interaction.active().includes('resize'));
  });
  /** The next drag or resize begins without the last one. */
  private readonly frame = linkedSignal<boolean, Frame | null>({ source: this.isRunning, computation: () => null });
  /** What is in line where the nodes are now: an extent, an interceptor or the application may have stopped them. */
  private readonly guides = computed<readonly Guide[]>(() => {
    const frame = this.isRunning() ? this.frame() : null;
    const box = frame && getUnionOfRects(frame.nodes.flatMap((wanted) => this.rectNow(wanted) ?? []));
    return box ? [...findGuides(frame.scene, 'x', box), ...findGuides(frame.scene, 'y', box)] : [];
  });

  /** The resizes that run, by the meta all frames of one share. */
  private readonly resizes = new WeakMap<TransactionMeta, ResizeFrames>();

  constructor() {
    const { transactions, viewport } = this.runtime;
    inject(ViewContainerRef).createComponent(HelperLinesView, {
      injector: inject(Injector),
      bindings: [inputBinding('guides', this.guides), inputBinding('zoom', () => viewport.viewport().zoom)],
    });
    const end = transactions.intercept((changes, next, meta) => {
      next(meta.gesture === 'resize' && meta.live ? untracked(() => this.resize(changes, meta)) : changes);
    });
    inject(DestroyRef).onDestroy(end);
  }

  /**
   * One step of a drag.
   *
   * @internal
   */
  drag(positions: Parameters<DragModifier>[0], { pointer }: DragModifierContext): ReturnType<DragModifier> {
    const { nodes } = this.runtime;
    // A flow inside a node of this one runs the modifiers of both.
    const isOther = injectFlowRuntime().nodes !== nodes;
    return untracked(() => {
      // Without a pointer it is an arrow key. Its step can be shorter than the tolerance, and a node that snaps
      // back after each one would never leave its line.
      if (isOther || !pointer || !this.isOn()) return positions;
      const wanted = [...positions].flatMap(([id, { x, y }]): Placed[] => {
        const { width, height } = nodes.geometry(id)?.dimensions ?? { width: 0, height: 0 };
        return width > 0 && height > 0 ? [{ id, rect: { x, y, width, height } }] : [];
      });
      const box = getUnionOfRects(wanted.map(({ rect }) => rect));
      if (!box) return positions;

      const growing = new Set(wanted.flatMap(({ id }) => this.growingParent(id)));
      const isOut = (id: string): boolean => positions.has(id) || growing.has(id) || isBelow(id, positions, nodes);
      const scene = { box, neighbours: this.neighbours(box, isOut), moving: { x: both, y: both } };
      const by = {
        x: findOffset(scene, 'x', this.tolerance()) ?? 0,
        y: findOffset(scene, 'y', this.tolerance()) ?? 0,
      };
      const push = <Point extends XYPosition>(point: Readonly<Point>): Point => ({
        ...point,
        x: point.x + by.x,
        y: point.y + by.y,
      });
      this.frame.set({ scene, nodes: wanted.map(({ id, rect }) => ({ id, rect: push(rect) })) });
      return new Map(Array.from(positions, ([id, position]) => [id, push(position)]));
    });
  }

  private resize(changes: TransactionChanges, meta: TransactionMeta): TransactionChanges {
    const change = changes.nodeChanges.find((each) => each.type === 'dimensions' && each.resizing !== undefined);
    if (change?.type !== 'dimensions' || !change.dimensions) return changes;
    let frames = this.resizes.get(meta);
    if (!change.resizing) return frames?.end(changes) ?? changes;
    if (!frames) {
      const node = this.runtime.nodes.internalNode(change.id);
      if (!node) return changes;
      this.resizes.set(meta, (frames = new ResizeFrames(this.runtime, node)));
    }
    return frames.next(changes, change.dimensions, this.placeResized);
  }

  private readonly placeResized: PlaceResized = (id, { box, moving }, bounds) => {
    if (!this.isOn()) return box;
    const own = new Set([id]);
    const growing = this.growingParent(id);
    const isOut = (other: string): boolean =>
      other === id || growing.includes(other) || isBelow(other, own, this.runtime.nodes);
    const scene = { box, neighbours: this.neighbours(box, isOut), moving };
    const placed = snapResize(scene, this.tolerance(), bounds);
    this.frame.set({ scene, nodes: [{ id, rect: placed }] });
    return placed;
  };

  private rectNow({ id, rect }: Placed): Rect | undefined {
    const { positionAbsolute: at, dimensions } = this.runtime.nodes.geometry(id) ?? {};
    // The browser measures whole pixels: a size that differs by less than one is the one that was given.
    const size = (now: number, given: number): number => (Math.abs(now - given) < 1 ? given : now);
    return (
      at &&
      dimensions && {
        x: at.x,
        y: at.y,
        width: size(dimensions.width, rect.width),
        height: size(dimensions.height, rect.height),
      }
    );
  }

  /** How far a box may go, in flow units. On a grid it goes nowhere: then only what is in line there is shown. */
  private tolerance(): number {
    const { options } = this.runtime;
    return options.get('snapToGrid')() ? EPSILON : this.inFlow(this.helperLinesTolerance());
  }

  private neighbours(box: Rect, isOut: (id: string) => boolean): Rect[] {
    return neighboursOf(this.runtime, box, this.tolerance(), this.inFlow(this.helperLinesReach()), isOut);
  }

  private inFlow(pixels: number): number {
    return pixels / this.runtime.viewport.viewport().zoom;
  }

  /** The parent that grows with a node, if there is one. Its edges would follow the node instead of holding it. */
  private growingParent(id: string): string[] {
    const { parentId, expandParent } = this.runtime.nodes.node(id) ?? {};
    return parentId && expandParent ? [parentId] : [];
  }
}
