import { effect, signal, untracked, type EffectRef } from '@angular/core';
import { dragSession, isSelectable, selectOnDragStart, type DragState, type XYPosition } from '@wireloom/kernel';
import type { LiveTransaction } from '../contracts';
import type { GestureSession, PointerSample } from '../types';
import { noop } from '../utils/noop';
import type { DragContext, DragFlow } from './drag-flow';

type Step = NonNullable<ReturnType<typeof dragSession.start>>;

/** What starts a drag. */
export interface DragStart {
  /** The name of the gesture. */
  readonly gesture: string;
  /** The pressed node, `null` for the box around the selected nodes. */
  readonly nodeId: string | null;
  /** The press. */
  readonly down: PointerSample;
  /** Where the drag begins: the sample that crossed the threshold, or the press when there is none. */
  readonly sample: PointerSample;
  /** Whether another drag runs, of another finger. */
  readonly beside: boolean;
}

/**
 * One drag, from the threshold to the release. The kernel decides where the nodes go. This class gives it
 * the flow as it is, and carries out what it asks for, in one live transaction.
 */
export class Drag implements GestureSession {
  private readonly live: LiveTransaction;
  private state: DragState | null = null;
  private last: PointerSample;
  /** The viewport of the last step. */
  private seen: DragContext['viewport'] | null = null;
  private velocity: Readonly<XYPosition> | null = null;
  /** The frames of the auto-pan, and how many of them have moved the viewport. */
  private readonly frames = signal(0);
  private panned = 0;
  private cancelFrame = noop;
  private following: EffectRef | undefined;

  constructor(
    private readonly flow: DragFlow,
    private readonly begun: DragStart,
  ) {
    const { gesture, nodeId, down, sample } = begun;
    this.last = sample;
    this.live = flow.transactions.begin({ origin: 'user', gesture });
    if (nodeId !== null) this.select(nodeId);

    const context = flow.context();
    const { geometry, options } = context;
    const step = dragSession.start(
      // Where the drag begins, but still the press: what is under the pointer by now does not count.
      { nodeId, sample: { ...sample, button: down.button, target: down.target } },
      {
        ...context,
        geometry: { ...geometry, nodes: flow.candidates(nodeId) },
        // The threshold has been crossed.
        options: { ...options, nodeDragThreshold: 0, multiSelectionActive: this.isMultiSelecting() },
      },
    );
    if (!step) {
      this.finish(() => this.live.commit());
      return;
    }
    this.seen = context.viewport;
    this.apply(step);
    if (this.isActive()) this.followViewport();
  }

  /** Whether the drag goes on. */
  isActive(): boolean {
    return this.state?.status === 'active';
  }

  /** Whether the drag moves a node. */
  moves(id: string): boolean {
    return this.state?.drag?.items.some((item) => item.id === id) ?? false;
  }

  move(sample: PointerSample): void {
    this.autoPan(untracked(this.frames));
    this.last = sample;
    this.step((state, context) => {
      // The sample that began the drag comes again as the first move. As upstream, it does not pan yet.
      const { options } = context;
      const autoPanOnNodeDrag = options.autoPanOnNodeDrag && sample !== this.begun.sample;
      return dragSession.move(state, sample, { ...context, options: { ...options, autoPanOnNodeDrag } });
    });
  }

  end(sample: PointerSample): void {
    this.autoPan(untracked(this.frames));
    this.last = sample;
    this.step((state, context) => dragSession.end(state, sample, context));
  }

  /** A pinch takes the finger. The nodes stay where they are. */
  yield(): void {
    this.end(this.last);
  }

  cancel(): void {
    const { state } = this;
    // A flow ends its gestures before it goes. One that is gone has nothing left to move back.
    if (state?.status !== 'active' || this.flow.destroyRef.destroyed) return;
    if (this.isGone(state)) {
      // Its nodes were removed, which is no reason to move the others back. The session finds out itself.
      this.tick();
      return;
    }
    this.state = dragSession.cancel(state, this.flow.context()).state;
    this.finish(() => {
      this.live.rollback();
    });
  }

  private isGone({ nodeId, drag }: DragState): boolean {
    const isThere = (id: string): boolean => untracked(() => this.flow.nodes.node(id)) !== undefined;
    return nodeId === null ? !drag?.items.some(({ id }) => isThere(id)) : !isThere(nodeId);
  }

  /** With a second finger the key would take the nodes of the first one along. */
  private isMultiSelecting(): boolean {
    return this.flow.selectionOptions().multiSelectionActive && !this.begun.beside;
  }

  /** Selects the pressed node or clears the selection, before it is known which nodes are dragged. */
  private select(id: string): void {
    const { nodes, edges, selection } = this.flow;
    const options = { ...this.flow.selectionOptions(), multiSelectionActive: this.isMultiSelecting() };
    untracked(() => {
      const node = nodes.node(id);
      if (!node) return;
      const selected = { nodeIds: nodes.selectedIds(), edgeIds: edges.selectedIds() };
      this.live.update(selectOnDragStart(selected, node, options));
      // As a click on the node does.
      const selects = options.selectNodesOnDrag && isSelectable(node, options.elementsSelectable);
      if (selects && selection.boxActive()) selection.setBoxActive(false);
    });
  }

  /**
   * Keeps the nodes under the pointer while the viewport moves: by the auto-pan, or by something else, such
   * as the wheel, a transition or the application. An effect, because a bound viewport changes without an
   * event, and because the views run right after it. The auto-pan would otherwise move the viewport in a
   * frame and the nodes in the next one, and they would trail behind the pointer.
   */
  private followViewport(): void {
    this.following = effect(
      () => {
        const frames = this.frames();
        const { viewport } = this.flow.viewport;
        viewport();
        untracked(() => {
          this.autoPan(frames);
          if (viewport() !== this.seen) this.tick();
        });
      },
      { injector: this.flow.injector },
    );
  }

  /** Moves the viewport for the frames that have passed. Also before a sample, which may come before the effect. */
  private autoPan(frames: number): void {
    const passed = frames - this.panned;
    this.panned = frames;
    const { velocity, state } = this;
    if (passed === 0 || !velocity || !state) return;
    const by = { x: velocity.x * passed, y: velocity.y * passed };
    this.tick(this.isGone(state) ? undefined : this.flow.viewport.panBy(by));
  }

  private tick(viewportDelta: Readonly<XYPosition> = { x: 0, y: 0 }): void {
    const time = this.flow.clock.now();
    this.step((state, context) => dragSession.tick(state, { time, viewportDelta }, context));
  }

  private step(next: (state: DragState, context: DragContext) => Step): void {
    if (!this.state || !this.isActive()) return;
    const context = this.flow.context();
    this.seen = context.viewport;
    this.apply(next(this.state, context));
  }

  /** Carries out what the session asks for. A handler it tells may end the drag. */
  private apply({ state, effects }: Step): void {
    this.state = state;
    const isCurrent = (): boolean => this.state === state;
    for (const effect of effects) {
      if (effect.type === 'changes' && isCurrent()) this.live.update({ nodeChanges: effect.nodeChanges });
    }
    // Before the stop event, whose handler may read or save the flow.
    if (state.status !== 'active' && isCurrent()) this.finish(() => this.live.commit());
    for (const effect of effects) {
      if (!isCurrent()) return;
      if (effect.type === 'event') this.flow.events.emit(effect.name, { event: this.last.event, ...effect.detail });
      else if (effect.type === 'autoPan') this.pan(effect.velocity);
    }
  }

  private finish(end: () => void): void {
    this.pan(null);
    this.following?.destroy();
    end();
  }

  /** Moves the viewport by this much in every frame, until it is told otherwise. */
  private pan(velocity: Readonly<XYPosition> | null): void {
    const isPanning = this.velocity !== null;
    this.velocity = velocity;
    if (!velocity) this.cancelFrame();
    else if (!isPanning) this.panInNextFrame();
  }

  private panInNextFrame(): void {
    this.cancelFrame = this.flow.clock.frame(() => {
      this.frames.update((count) => count + 1);
      this.panInNextFrame();
    });
  }
}
