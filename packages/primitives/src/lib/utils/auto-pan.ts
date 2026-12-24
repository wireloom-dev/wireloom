import { effect, signal, untracked, type EffectRef, type Injector } from '@angular/core';
import type { XYPosition } from '@wireloom/kernel';
import type { FlowClock, ViewportState } from '../contracts';
import { noop } from './noop';

/** What an {@link AutoPan} needs of the flow. */
export interface AutoPanFlow {
  readonly injector: Injector;
  readonly viewport: ViewportState;
  readonly clock: FlowClock;
}

/**
 * Follows the viewport for a gesture, and moves it in every frame while the gesture asks for that.
 *
 * The callback of the clock only counts a frame. The viewport moves in an effect, right before the views run,
 * or with the next sample when that comes first. Otherwise the transform would be written in one frame and
 * what the views draw in the next one, and it would trail behind the pointer.
 */
export class AutoPan {
  private readonly frames = signal(0);
  private panned = 0;
  private velocity: Readonly<XYPosition> | null = null;
  private cancelFrame = noop;
  private seen;
  private readonly following: EffectRef;

  /**
   * @param flow - the flow of the gesture
   * @param moved - runs after every frame of the auto-pan, with what the viewport has really moved by, and
   *   with zero after something else moved the viewport
   * @param mayPan - asked before the auto-pan moves the viewport; `moved` runs after a refusal too
   */
  constructor(
    private readonly flow: AutoPanFlow,
    private readonly moved: (delta: Readonly<XYPosition>) => void,
    private readonly mayPan: () => boolean = () => true,
  ) {
    const { viewport } = flow.viewport;
    this.seen = untracked(viewport);
    this.following = effect(
      () => {
        this.frames();
        viewport();
        this.catchUp();
      },
      { injector: flow.injector },
    );
  }

  /** Makes up for the frames that have passed. Call it before the gesture handles a sample. */
  catchUp(): void {
    untracked(() => {
      const { viewport } = this.flow;
      const passed = this.frames() - this.panned;
      this.panned += passed;
      const { velocity } = this;
      const isDue = velocity !== null && passed > 0;
      const delta =
        isDue && this.mayPan() ? viewport.panBy({ x: velocity.x * passed, y: velocity.y * passed }) : { x: 0, y: 0 };
      const now = viewport.viewport();
      if (!isDue && now === this.seen) return;
      this.seen = now;
      this.moved(delta);
    });
  }

  /** Moves the viewport by this much in every frame from now on, or no more. */
  pan(velocity: Readonly<XYPosition> | null): void {
    const isPanning = this.velocity !== null;
    this.velocity = velocity;
    if (!velocity) this.cancelFrame();
    else if (!isPanning) this.count();
  }

  /** Ends both. Call it when the gesture ends. */
  stop(): void {
    this.pan(null);
    this.following.destroy();
  }

  private count(): void {
    this.cancelFrame = this.flow.clock.frame(() => {
      this.frames.update((count) => count + 1);
      this.count();
    });
  }
}
