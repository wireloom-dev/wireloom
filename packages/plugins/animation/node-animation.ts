import { signal, untracked, type Signal } from '@angular/core';
import {
  easeCubicInOut,
  type NodeChange,
  type TransactionChanges,
  type TransactionMeta,
  type XYPosition,
} from '@wireloom/kernel';
import type { FlowRuntime, LiveTransaction, Unregister } from '@wireloom/primitives';
import { followReducedMotion, type ReducedMotion } from './reduced-motion';

/** Where a node goes. A node is one, so the result of a layout can be passed as it is. */
export interface NodeTarget {
  /** The node. */
  readonly id: string;
  /** The position in the terms of the node: relative to its parent and its origin. */
  readonly position: Readonly<XYPosition>;
}

/** How nodes move. */
export interface NodeAnimationOptions {
  /**
   * Milliseconds. With 0 the nodes are moved at once.
   *
   * @default 300
   */
  readonly duration?: number;
  /**
   * From the elapsed fraction to the covered one.
   *
   * @default `easeCubicInOut`
   */
  readonly ease?: (t: number) => number;
}

/** Moves the nodes of one flow over time. */
export interface NodeAnimation {
  /** Whether nodes are on their way. */
  readonly running: Signal<boolean>;
  /** Whether the person has asked for less motion. Use it for the duration of your own transitions. */
  readonly reducedMotion: Signal<boolean>;
  /**
   * Moves nodes to their targets. All of it is one transaction, so one undo step.
   *
   * A call while nodes are on their way joins that transaction. A node it names goes on from where it is to the
   * new target; the others keep their way and their time.
   *
   * Somebody else who moves, resizes, replaces or removes a node of the transaction ends the animation: every
   * node is put at its target, the transaction is committed, and then the other write is applied. An undo takes
   * the animation back instead.
   *
   * With `prefers-reduced-motion` the nodes are moved at once. On a server nothing happens.
   *
   * @param targets - where the nodes go; ids the flow does not have are ignored
   * @param options - the duration and the easing
   * @returns whether every node of this call arrived at its target: `false` after `cancel()`, when a later call
   *   sent one of them elsewhere, when one of them was being dragged or was removed, and on a server
   */
  animateNodes(targets: readonly NodeTarget[], options?: NodeAnimationOptions): Promise<boolean>;
  /** Stops and puts every node back where it was before the animation. */
  cancel(): void;
}

/** One call of `animateNodes()`. */
interface Run {
  readonly start: number;
  readonly duration: number;
  readonly ease: (t: number) => number;
  readonly settle: (arrived: boolean) => void;
  /** The nodes of this call that are still on their way. */
  left: number;
  /** Whether one of them will not get to where this call sent it. */
  lost: boolean;
}

interface Leg {
  readonly from: Readonly<XYPosition>;
  readonly to: Readonly<XYPosition>;
  readonly run: Run;
}

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

/** Takes a node out of the hands of a call. */
function leave(run: Run, arrived: boolean): void {
  run.lost ||= !arrived;
  run.left -= 1;
  if (run.left === 0) run.settle(!run.lost);
}

/** Whether a write by somebody else concerns where a node is, or whether it is at all. */
const takesOver = (change: NodeChange): boolean =>
  change.type !== 'select' && change.type !== 'data' && !(change.type === 'dimensions' && !change.setAttributes);

/** The animation of one flow: one live transaction, however many calls and frames it takes. */
export class NodeAnimator implements NodeAnimation {
  private readonly legs = new Map<string, Leg>();
  /** Every node the open transaction has to do with, also the ones that have arrived. */
  private readonly touched = new Set<string>();
  private readonly active = signal(false);
  private readonly motion: ReducedMotion;
  private readonly clock: FlowRuntime['clock'];
  private readonly nodes: FlowRuntime['nodes'];
  private readonly transactions: FlowRuntime['transactions'];
  private live: LiveTransaction | undefined;
  private stopGuard: Unregister | undefined;
  private stopFrame: Unregister | undefined;
  private destroyed = false;

  readonly running = this.active.asReadonly();
  readonly reducedMotion: Signal<boolean>;

  constructor(
    { clock, nodes, transactions }: FlowRuntime,
    view: Window | null,
    private readonly inBrowser: boolean,
  ) {
    // Now, because the flow may be gone when they are needed last.
    this.clock = clock;
    this.nodes = nodes;
    this.transactions = transactions;
    this.motion = followReducedMotion(view, (reduced) => {
      if (reduced) this.finish(true);
    });
    this.reducedMotion = this.motion.reduced;
  }

  animateNodes(targets: readonly NodeTarget[], options: NodeAnimationOptions = {}): Promise<boolean> {
    if (!this.inBrowser || this.destroyed) return Promise.resolve(false);
    return new Promise((settle) => {
      untracked(() => {
        this.go(targets, options, settle);
      });
    });
  }

  cancel(): void {
    untracked(() => {
      this.finish(false);
    });
  }

  /** Puts the nodes at their targets and ends for good. */
  destroy(): void {
    this.destroyed = true;
    try {
      this.finish(true);
    } catch {
      // The flow has gone first and takes no more writes. `finish` has let go of everything by then.
    }
    this.motion.destroy();
  }

  private go(
    targets: readonly NodeTarget[],
    { duration = 300, ease = easeCubicInOut }: NodeAnimationOptions,
    settle: (arrived: boolean) => void,
  ): void {
    const run: Run = {
      start: this.clock.now(),
      duration: this.motion.reduced() ? 0 : duration,
      ease,
      settle,
      left: 0,
      lost: false,
    };
    // By id: the last target of a node counts.
    for (const [id, { x, y }] of new Map(targets.map(({ id, position }) => [id, position]))) {
      const node = this.nodes.node(id);
      if (!node) continue;
      // Somebody holds it.
      if (node.dragging || (!this.touched.has(id) && this.transactions.isLive(id))) {
        run.lost = true;
        continue;
      }
      const before = this.legs.get(id);
      if (!before && node.position.x === x && node.position.y === y) continue;
      if (before) leave(before.run, false);
      this.legs.set(id, { from: node.position, to: { x, y }, run });
      run.left += 1;
    }
    if (run.left === 0) {
      settle(!run.lost);
      return;
    }
    this.begin();
    if (run.duration > 0) this.schedule();
    else this.step(run.start);
  }

  private begin(): void {
    for (const id of this.legs.keys()) this.touched.add(id);
    if (this.live) return;
    this.live = this.transactions.begin({ origin: 'api', label: 'animate nodes' });
    this.stopGuard = this.transactions.intercept((changes, next, meta) => {
      this.guard(changes, meta);
      next(changes);
    });
    this.active.set(true);
  }

  private guard({ nodeChanges }: TransactionChanges, meta: TransactionMeta): void {
    if (meta === this.live?.meta) return;
    if (!nodeChanges.some((change) => this.touched.has(change.id) && takesOver(change))) return;
    // An undo takes the animation back. Anybody else finds the nodes where they belong.
    this.finish(meta.origin !== 'history');
  }

  private schedule(): void {
    this.stopFrame = this.clock.frame(this.step, this);
  }

  /** One frame. */
  private readonly step = (time: number): void => {
    const { live } = this;
    if (!live) return;
    const nodeChanges: NodeChange[] = [];
    const over: (readonly [Run, boolean])[] = [];
    for (const [id, { from, to, run }] of this.legs) {
      // An array of the application may have dropped it, which is no write anybody hears of.
      if (!this.nodes.node(id)) {
        this.legs.delete(id);
        over.push([run, false]);
        continue;
      }
      const elapsed = (time - run.start) / run.duration;
      // A duration of 0 has no fraction.
      const done = !(run.duration > 0 && elapsed < 1);
      const share = done ? 1 : run.ease(elapsed);
      const position = done ? to : { x: between(from.x, to.x, share), y: between(from.y, to.y, share) };
      nodeChanges.push({ id, type: 'position', position });
      if (done) {
        this.legs.delete(id);
        over.push([run, true]);
      }
    }
    live.update({ nodeChanges });
    // A handler of the application may have ended or restarted the animation meanwhile.
    if (this.live === live) {
      if (this.legs.size > 0) this.schedule();
      else {
        this.close();
        live.commit();
      }
    }
    for (const [run, arrived] of over) leave(run, arrived);
  };

  /** Ends the transaction: with every node at its target, or taken back. */
  private finish(arrive: boolean): void {
    const { live } = this;
    if (!live) return;
    const legs = [...this.legs];
    this.legs.clear();
    // First, so that what is written below is not looked at again.
    this.close();
    let arrived = false;
    try {
      if (arrive) {
        live.update({
          nodeChanges: legs.flatMap(([id, { to }]): NodeChange[] =>
            this.nodes.node(id) ? [{ id, type: 'position', position: to }] : [],
          ),
        });
        live.commit();
        arrived = true;
      } else live.rollback();
    } finally {
      for (const [id, { run }] of legs) leave(run, arrived && this.nodes.node(id) !== undefined);
    }
  }

  private close(): void {
    this.live = undefined;
    this.touched.clear();
    this.stopFrame?.();
    this.stopGuard?.();
    this.active.set(false);
  }
}
