import { Injector, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { fitViewport, type FitViewOptions, type Viewport } from '@wireloom/kernel';
import { FitViewController, FlowOptions, NodesState, ViewportState } from '../contracts';
import type { Unregister } from '../types';
import { sameViewport } from '../utils/equality';
import { onServer } from '../utils/is-browser';
import { noop } from '../utils/noop';

/** A fit that waits. */
interface Request {
  readonly options: FitViewOptions;
  /** Whether the application has rendered since. Until then a node that is missing may still arrive. */
  readonly rendered: boolean;
}

/** The fit that was done last. */
interface Fit {
  readonly options: FitViewOptions;
  /** Where the nodes were. */
  readonly epoch: number;
  /** Where it goes; nowhere without a node to show. */
  readonly target: Viewport | null;
  /** What was on the screen right after it began. */
  shown?: Viewport;
  /** Whether it arrived, once that is known. */
  ended?: boolean;
}

/** The promise that all calls share until the last fit is over. */
interface Answer {
  readonly promise: Promise<boolean>;
  readonly settle: (ended: boolean) => void;
}

function createAnswer(): Answer {
  let settle: Answer['settle'] | undefined;
  const promise = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  return { promise, settle: (ended) => settle?.(ended) };
}

/**
 * Fits at once when it can, otherwise when the nodes are measured. The behaviour of this directory tells
 * it when {@link ready} changes.
 *
 * An application writes its nodes and asks for a fit in the same handler, but its binding reaches the flow
 * with the next render. So the nodes are looked at once more after it: when they have changed, and nothing
 * else has moved the viewport, the fit is done again before anything is painted.
 */
export class DefaultFitViewController extends FitViewController {
  private readonly injector = inject(Injector);
  private readonly nodes = inject(NodesState);
  private readonly viewport = inject(ViewportState);
  private readonly options = inject(FlowOptions);
  private readonly fitFirst = this.options.get('fitView');
  private readonly firstOptions = this.options.get('fitViewOptions');

  /** What the program has asked for. A newer request replaces it. */
  private readonly request = signal<Request | null>(null);
  /** Whether there has been a fit. It counts as the first one, whoever asked for it. */
  private readonly started = signal(false);
  private readonly next = computed(
    (): Request | null =>
      this.request() ?? (this.fitFirst() && !this.started() ? { options: this.firstOptions(), rendered: true } : null),
  );

  override readonly pending = computed(() => this.next() !== null);
  /** Whether what waits can be done now. */
  readonly ready = computed(() => {
    const next = this.next();
    return next !== null && this.isKnown(next);
  });

  private fit: Fit | null = null;
  private answer: Answer | null = null;
  /** Takes back the look after the next render. */
  private cancelLook: Unregister | null = null;

  constructor() {
    super();
    // Nothing is measured there, and an effect would ask for a pass. The first fit is part of the first
    // viewport, see `ViewportState`.
    onServer(() => {
      this.fitView = () => Promise.resolve(false);
      this.follow = noop;
    });
  }

  override fitView(options: FitViewOptions = {}): Promise<boolean> {
    const { promise } = (this.answer ??= createAnswer());
    untracked(() => {
      // Takes over an array of the application that nobody has delivered.
      this.nodes.list();
      this.request.set({ options, rendered: false });
      this.run();
      this.lookAgain();
    });
    return promise;
  }

  /** Does what waits as soon as it can be done. Needs the injection context of the flow. */
  follow(): void {
    effect(() => {
      if (this.ready()) this.run();
    });
  }

  /** Does what waits, if it can be done. */
  run(): void {
    untracked(() => {
      const next = this.next();
      if (!next || !this.isKnown(next)) return;
      const { options } = next;
      const constraints = {
        size: this.viewport.size(),
        minZoom: this.options.get('minZoom')(),
        maxZoom: this.options.get('maxZoom')(),
      };
      const target = fitViewport(this.nodes.lookup(), constraints, options);
      const fit: Fit = { options, epoch: this.nodes.geometryEpoch(), target };
      this.fit = fit;
      this.request.set(null);
      this.started.set(true);
      const moved = target ? this.viewport.setViewport(target, options) : Promise.resolve(false);
      fit.shown = this.viewport.viewport();
      // As upstream, an animated fit does not hold up the flow.
      this.viewport.markInitialized();
      void moved.then((ended) => {
        fit.ended = ended;
        this.settle();
      });
    });
  }

  /** Forgets the flow, so that the next one in a provider is fitted anew. */
  reset(): void {
    this.cancelLook?.();
    this.cancelLook = null;
    this.fit = null;
    this.request.set(null);
    this.started.set(false);
    this.answer?.settle(false);
    this.answer = null;
  }

  private isKnown({ options: { nodes }, rendered }: Request): boolean {
    const { width, height } = this.viewport.size();
    if (width === 0 || height === 0 || this.nodes.ids().length === 0) return false;
    if (!nodes) return this.nodes.nodesInitialized();
    return nodes.every(({ id }) => {
      const node = this.nodes.node(id);
      // A hidden node is never measured.
      return node ? node.hidden === true || this.nodes.measured(id) !== undefined : rendered;
    });
  }

  private lookAgain(): void {
    if (this.cancelLook) return;
    const hook = afterNextRender(
      {
        write: () => {
          this.cancelLook = null;
          this.rendered();
        },
      },
      { injector: this.injector },
    );
    this.cancelLook = () => {
      hook.destroy();
    };
  }

  private rendered(): void {
    const { fit } = this;
    const request = this.request();
    if (request && this.nodes.ids().length === 0) {
      this.request.set(null);
      this.fit = { options: request.options, epoch: this.nodes.geometryEpoch(), target: null, ended: false };
    } else {
      const again =
        request ?? (fit && fit.epoch !== this.nodes.geometryEpoch() && !this.isInterrupted(fit) ? fit : null);
      if (again) {
        this.request.set({ options: again.options, rendered: true });
        this.run();
      }
    }
    this.settle();
  }

  /** Whether something else has moved the viewport since. */
  private isInterrupted({ options, target, shown, ended }: Fit): boolean {
    if (!target) return false;
    if (options.duration) return ended === false;
    const viewport = this.viewport.viewport();
    // In a controlled flow the target arrives when the application accepts it.
    return viewport !== shown && !sameViewport(viewport, target);
  }

  /** Answers when the last fit is over and none is due. */
  private settle(): void {
    if (this.fit?.ended === undefined || this.cancelLook || untracked(this.request)) return;
    this.answer?.settle(this.fit.ended);
    this.answer = null;
  }
}
