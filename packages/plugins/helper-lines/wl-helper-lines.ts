import {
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
  type ResizeModifier,
  type ResizeModifierContext,
  type XYPosition,
} from '@wireloom/kernel';
import { injectFlowRuntime, provideWireloom, withDragModifiers, withResizeModifiers } from '@wireloom/primitives';
import { EPSILON, findGuides, findOffset, type Guide, type Scene } from './align';
import { HelperLinesView } from './helper-lines-view';
import { neighboursOf } from './neighbours';
import { boundsOf, isBelow, isGrowing, movingSides } from './resize-bounds';
import { snapResize } from './resize-box';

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

/** The modifiers of every flow with the directive. They find the directive of the flow they run in. */
const snapDrag: DragModifier = (positions, context) => inject(WlHelperLines).drag(positions, context);
const snapResizing: ResizeModifier = (rect, context) => inject(WlHelperLines).resize(rect, context);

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
  providers: [provideWireloom(withDragModifiers(snapDrag), withResizeModifiers(snapResizing))],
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

  constructor() {
    const { viewport } = this.runtime;
    inject(ViewContainerRef).createComponent(HelperLinesView, {
      injector: inject(Injector),
      bindings: [inputBinding('guides', this.guides), inputBinding('zoom', () => viewport.viewport().zoom)],
    });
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

  /**
   * One step of a resize.
   *
   * @internal
   */
  resize(rect: Readonly<Rect>, context: ResizeModifierContext): Readonly<Rect> {
    const { runtime } = this;
    const { nodes } = runtime;
    // A flow inside a node of this one runs the modifiers of both.
    const isOther = injectFlowRuntime().nodes !== nodes;
    return untracked(() => {
      const node = nodes.internalNode(context.nodeId);
      if (isOther || !node || !context.pointer || !this.isOn()) return rect;
      const { id } = node;
      const growing = this.growingParent(id);
      const parent = growing[0] === undefined ? undefined : nodes.internalNode(growing[0]);
      if (isGrowing(rect, parent)) return rect;
      const own = new Set([id]);
      const isOut = (other: string): boolean => other === id || growing.includes(other) || isBelow(other, own, nodes);
      const scene = {
        box: rect,
        neighbours: this.neighbours(rect, isOut),
        moving: movingSides(rect, context.start),
      };
      const placed = snapResize(scene, this.tolerance(), boundsOf(node, parent, context, runtime));
      this.frame.set({ scene, nodes: [{ id, rect: placed }] });
      return placed;
    });
  }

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
