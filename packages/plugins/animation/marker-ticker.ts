import {
  effect,
  runInInjectionContext,
  signal,
  untracked,
  type EffectRef,
  type Injector,
  type Signal,
} from '@angular/core';
import type { FlowRuntime, Unregister } from '@wireloom/primitives';
import { followReducedMotion, type ReducedMotion } from './reduced-motion';
import { transformAt, type Track } from './track';

/** An element that travels along a path. */
export interface Marker {
  readonly element: Element;
  readonly track: Signal<Track>;
  /** Milliseconds from one end to the other; 0 or less to stand still. */
  readonly duration: Signal<number>;
}

/** Where a marker stands when it does not move. */
const REST = 0.5;
/** How far outside of the pane a path still counts as in view, so that a marker at its end does not stop. */
const MARGIN = 20;

/** The fraction of the way at a time. */
export const fractionAt = (time: number, duration: number): number =>
  duration > 0 ? (time % duration) / duration : REST;

/**
 * Moves the markers of one flow: one frame request for all of them, and none while no path is in view. A frame
 * writes attributes and no signal, so it causes no change detection.
 */
export class MarkerTicker {
  private readonly markers = new Set<Marker>();
  private readonly added = signal(0);
  private readonly motion: ReducedMotion;
  private readonly clock: FlowRuntime['clock'];
  private readonly viewport: FlowRuntime['viewport'];
  private inView: readonly Marker[] = [];
  private stopFrame: Unregister | undefined;
  private watcher: EffectRef | undefined;

  readonly reducedMotion: Signal<boolean>;

  constructor(
    { clock, viewport }: FlowRuntime,
    view: Window | null,
    private readonly injector: Injector,
  ) {
    this.clock = clock;
    this.viewport = viewport;
    this.motion = followReducedMotion(view, (reduced) => {
      if (reduced) for (const marker of this.markers) this.place(marker, REST);
    });
    this.reducedMotion = this.motion.reduced;
  }

  /** The time of the flow, for where a marker starts. */
  now(): number {
    return this.clock.now();
  }

  add(marker: Marker): Unregister {
    this.markers.add(marker);
    // For the server nothing is added, so nothing is watched there.
    this.watcher ??= runInInjectionContext(this.injector, () =>
      effect(
        () => {
          this.look();
        },
        { manualCleanup: true },
      ),
    );
    this.added.update((count) => count + 1);
    return () => {
      this.markers.delete(marker);
      this.added.update((count) => count + 1);
    };
  }

  destroy(): void {
    this.watcher?.destroy();
    this.rest();
    this.motion.destroy();
  }

  /** Finds the markers that can be seen. Runs when the viewport, a path or the set of markers has changed. */
  private look(): void {
    this.added();
    const still = this.motion.reduced();
    const { x, y, zoom } = this.viewport.viewport();
    const { width, height } = this.viewport.size();
    const left = -x / zoom - MARGIN;
    const top = -y / zoom - MARGIN;
    const right = (width - x) / zoom + MARGIN;
    const bottom = (height - y) / zoom + MARGIN;
    this.inView =
      still || width <= 0 || height <= 0
        ? []
        : [...this.markers].filter(({ track, duration }) => {
            const { bounds } = track();
            return duration() > 0 && bounds.x2 >= left && bounds.x <= right && bounds.y2 >= top && bounds.y <= bottom;
          });
    untracked(() => {
      if (this.inView.length === 0) this.rest();
      else this.stopFrame ??= this.clock.frame(this.step, this);
    });
  }

  private readonly step = (time: number): void => {
    this.stopFrame = this.clock.frame(this.step, this);
    for (const marker of this.inView) this.place(marker, fractionAt(time, marker.duration()));
  };

  private place({ element, track }: Marker, fraction: number): void {
    element.setAttribute('transform', transformAt(track(), fraction));
  }

  private rest(): void {
    this.stopFrame?.();
    this.stopFrame = undefined;
  }
}
