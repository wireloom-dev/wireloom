import { signal, type Signal } from '@angular/core';
import type { FlowRuntime, NodeChange, Transaction, Unregister } from '@wireloom/primitives';
import { REFRESH } from './flow-recorder';
import { keyOf, type Counts } from './transaction-parts';

/** A node or an edge and how often it was written. */
export interface Busy {
  readonly name: string;
  readonly times: number;
}

export interface FrameNumbers {
  /** Frames in a second, over the last frames. */
  readonly rate: number;
  /** Milliseconds between two frames, the average and the longest one of the last second. */
  readonly average: number;
  readonly longest: number;
  /** Frames of more than 50 ms since the start. */
  readonly slow: number;
  /** Transactions, and frames of live ones, since the start. */
  readonly steps: number;
  /** What the last frame that changed something has written. */
  readonly last: Counts;
  /** What was written most often. */
  readonly busiest: readonly Busy[];
}

const nothing: FrameNumbers = {
  rate: 0,
  average: 0,
  longest: 0,
  slow: 0,
  steps: 0,
  last: { nodes: 0, edges: 0 },
  busiest: [],
};

/** A frame a user sees as a jerk. */
const SLOW = 50;
/** What is told is about the frames of this many milliseconds. */
const WINDOW = 1000;
const BUSIEST = 5;

/** Whether the edges and the children of a node look different after a change of it. */
const movesOthers = ({ type }: NodeChange): boolean => type !== 'select' && type !== 'data';

/**
 * Measures the time between frames, and counts what the transactions write. It asks for every frame, so it runs only
 * while its numbers are shown.
 */
export class FrameMeter {
  private readonly shown = signal(nothing);
  /** The numbers, a few times a second. */
  readonly numbers: Signal<FrameNumbers> = this.shown.asReadonly();

  private frames: number[] = [];
  private slow = 0;
  private steps = 0;
  private step: Transaction[] = [];
  private lastStep: readonly Transaction[] = [];
  /** How many steps the numbers about them are from. */
  private seen = 0;
  private readonly live = new Set<string>();
  private readonly times = new Map<string, number>();

  /** @param runtime - the flow */
  constructor(private readonly runtime: FlowRuntime) {}

  /** Starts from zero. */
  start(): Unregister {
    const { clock, events, transactions } = this.runtime;
    this.reset();
    let before: number | undefined;
    let shownAt = clock.now();
    let next: Unregister;
    const tick = (time: number): void => {
      if (before !== undefined) this.frame(time - before);
      before = time;
      if (time - shownAt >= REFRESH) {
        shownAt = time;
        this.show();
      }
      next = clock.frame(tick);
    };
    next = clock.frame(tick);
    const stops = [
      events.on('transactionFrame', (transaction) => {
        const key = keyOf(transaction.meta);
        const id = (transaction.nodeChanges[0] ?? transaction.edgeChanges[0])?.id;
        // The frame of a rollback comes when the transaction is over.
        if (id === undefined || transactions.isLive(id)) this.live.add(key);
        else this.live.delete(key);
        this.count(transaction);
      }),
      events.on('transaction', (transaction) => {
        // The frames of a live transaction have written it already.
        if (!this.live.delete(keyOf(transaction.meta))) this.count(transaction);
      }),
      () => {
        next();
      },
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }

  /** Counts from zero again. */
  reset(): void {
    this.frames = [];
    this.slow = 0;
    this.steps = 0;
    this.seen = 0;
    this.step = [];
    this.lastStep = [];
    this.live.clear();
    this.times.clear();
    this.shown.set(nothing);
  }

  private count(transaction: Transaction): void {
    this.steps += 1;
    this.step.push(transaction);
    for (const { id } of transaction.nodeChanges) this.add(`node ${id}`);
    for (const { id } of transaction.edgeChanges) this.add(`edge ${id}`);
  }

  private add(name: string): void {
    this.times.set(name, (this.times.get(name) ?? 0) + 1);
  }

  private frame(duration: number): void {
    this.frames.push(duration);
    if (duration > SLOW) this.slow += 1;
    if (this.step.length === 0) return;
    this.lastStep = this.step;
    this.step = [];
  }

  private show(): void {
    if (this.frames.length === 0) return;
    let sum = 0;
    let first = this.frames.length;
    while (first > 0 && sum < WINDOW) sum += this.frames[(first -= 1)] ?? 0;
    this.frames = this.frames.slice(first);
    const average = sum / this.frames.length;
    const { last, busiest } = this.shown();
    const isNew = this.seen !== this.steps;
    this.seen = this.steps;
    this.shown.set({
      rate: Math.round(1000 / average),
      average,
      longest: Math.max(...this.frames),
      slow: this.slow,
      steps: this.steps,
      last: isNew ? this.written() : last,
      busiest: isNew ? this.mostWritten() : busiest,
    });
  }

  private mostWritten(): readonly Busy[] {
    return [...this.times]
      .sort(([, a], [, b]) => b - a)
      .slice(0, BUSIEST)
      .map(([name, times]) => ({ name, times }));
  }

  /**
   * The elements the last frame has written, as far as transactions tell: a node that moves takes its children along,
   * and the edges of all of them.
   */
  private written(): Counts {
    const { nodes, edges } = this.runtime;
    const [only] = this.lastStep;
    if (!only) return nothing.last;
    const all = new Set<string>();
    const moved = new Set<string>();
    const move = (id: string): void => {
      if (moved.has(id)) return;
      moved.add(id);
      all.add(id);
      nodes.children(id).forEach(move);
    };
    const written = new Set<string>();
    for (const { nodeChanges, edgeChanges } of this.lastStep) {
      for (const change of nodeChanges) {
        if (movesOthers(change)) move(change.id);
        else all.add(change.id);
      }
      for (const { id } of edgeChanges) written.add(id);
    }
    for (const nodeId of moved) for (const { edgeId } of edges.connections({ nodeId })) written.add(edgeId);
    return { nodes: all.size, edges: written.size };
  }
}
