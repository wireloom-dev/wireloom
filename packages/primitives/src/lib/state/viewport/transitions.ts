import {
  createViewportTransition,
  type Dimensions,
  type Viewport,
  type ViewportHelperFunctionOptions,
  type ViewportTransition,
  type XYPosition,
} from '@wireloom/kernel';
import type { FlowClock } from '../../contracts';
import type { Unregister } from '../../types';
import { noop } from '../../utils/noop';

/** How the viewport gets to where it should be. A double click names the pointer and its event as well. */
export type TransitionOptions = Omit<ViewportHelperFunctionOptions, 'interpolate'> & {
  readonly interpolate?: 'smooth' | 'linear' | undefined;
  /** The point of the container the move is centred on; its centre by default. */
  readonly point?: Readonly<XYPosition>;
  /** The native event behind it. */
  readonly event?: MouseEvent;
};

/** Where the viewport should be, seen from where it is when the move starts. */
export type Target = (from: Viewport) => Viewport;

/** What a transition needs from the state. */
export interface TransitionHost {
  viewport(): Viewport;
  size(): Dimensions;
  /** Whether the application has put the viewport somewhere else since it was last shown. */
  replaced(): boolean;
  begin(event: MouseEvent | null): void;
  show(viewport: Viewport, event: MouseEvent | null): void;
  end(event: MouseEvent | null): void;
}

interface Transition {
  readonly created: number;
  readonly target: Target;
  readonly options: TransitionOptions;
  readonly settle: (finished: boolean) => void;
  way?: ViewportTransition;
}

/**
 * The transitions of one viewport, stepped by the clock.
 *
 * As upstream, a new one starts with the next frame and counts its time from the call. Until then the
 * one before goes on, and where the way starts and ends is read in that frame.
 */
export class Transitions {
  private running: Transition | null = null;
  private pending: Transition | null = null;
  private cancelFrame: Unregister = noop;

  constructor(
    private readonly clock: FlowClock,
    private readonly host: TransitionHost,
  ) {}

  /** Resolves with whether it ran to its end. */
  start(target: Target, options: TransitionOptions): Promise<boolean> {
    return new Promise((settle) => {
      this.pending?.settle(false);
      this.pending = { created: this.clock.now(), target, options, settle };
      this.schedule();
    });
  }

  /** Ends everything where it is. */
  stop(): void {
    const { pending } = this;
    this.pending = null;
    this.cancelFrame();
    pending?.settle(false);
    this.finish(false);
  }

  private readonly step = (time: number): void => {
    if (this.running) this.play(this.running, time);
    const next = this.pending;
    if (next) {
      this.pending = null;
      this.finish(false);
      this.running = next;
      this.play(next, time);
    }
    this.schedule();
  };

  private schedule(): void {
    if (this.running || this.pending) this.cancelFrame = this.clock.frame(this.step, this);
  }

  /** One frame. A handler it tells may end the transition or start another one. */
  private play(transition: Transition, time: number): void {
    const { host } = this;
    const { created, target, options } = transition;
    const event = options.event ?? null;
    const elapsed = time - created;
    if (!transition.way) {
      const from = host.viewport();
      transition.way = createViewportTransition(from, target(from), { ...options, size: host.size() });
      host.begin(event);
    } else if (host.replaced()) {
      this.finish(false);
      return;
    }
    if (this.running !== transition) return;
    host.show(transition.way.at(elapsed), event);
    if (this.running === transition && elapsed >= transition.way.duration) this.finish(true);
  }

  private finish(finished: boolean): void {
    const { running } = this;
    if (!running) return;
    this.running = null;
    if (running.way) this.host.end(running.options.event ?? null);
    running.settle(finished);
  }
}
