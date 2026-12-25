import { signal, type Signal } from '@angular/core';
import type {
  CommittedTransaction,
  FlowGesture,
  FlowRuntime,
  FlowTarget,
  PointerSample,
  Transaction,
  Unregister,
} from '@wireloom/primitives';
import { keyOf, type Counts } from './transaction-parts';

/** What became of a transaction. */
export type LogState = 'running' | 'committed' | 'taken back' | 'proposed';

/** One line of the log. The frames of a drag are one line. */
export interface LogEntry {
  readonly key: number;
  /** The whole transaction, or the last frame of one that was not committed. */
  readonly transaction: Transaction | CommittedTransaction;
  readonly state: LogState;
  readonly frames: number;
  /** Milliseconds since the panel was opened. */
  readonly time: number;
  /** Milliseconds from the first frame to the last. */
  readonly duration: number;
}

/** What one gesture did about a press. */
export interface Decision {
  readonly gesture: string;
  readonly what: string;
}

/** A pointer that went down, and what the gestures made of it. */
export interface Press {
  readonly key: number;
  readonly time: number;
  readonly pointerId: number;
  readonly pointer: string;
  readonly target: string;
  readonly decisions: readonly Decision[];
}

/** How many transactions and presses are kept. */
export const LOG_LIMIT = 100;
export const PRESS_LIMIT = 20;

/** Milliseconds between two updates of what the panel shows. A drag writes far more often. */
export const REFRESH = 150;

/** A press on the panel itself is nothing to look at. */
const ownGesture = 'wl-devtools-';
let recorders = 0;

const targetOf = ({ part, owner }: FlowTarget): string => {
  if (part.kind === 'node' || part.kind === 'edge') return `${part.kind} ${part.id}`;
  return owner ? `${part.kind} of ${owner.kind} ${owner.id}` : part.kind;
};

/**
 * Listens to a flow while the panel is open. It keeps references and computes nothing: what a tab shows is worked
 * out when the tab is there.
 */
export class FlowRecorder {
  private readonly log: LogEntry[] = [];
  private readonly shownLog = signal<readonly LogEntry[]>([]);
  private readonly shownPresses = signal<readonly Press[]>([]);
  private readonly stops: Unregister[];
  private readonly started: number;
  private refresh: Unregister | undefined;
  private keys = 0;
  private writes: Counts = { nodes: 0, edges: 0 };

  /** The transactions, the newest first. */
  readonly entries: Signal<readonly LogEntry[]> = this.shownLog.asReadonly();
  /** The presses, the newest first. */
  readonly presses: Signal<readonly Press[]> = this.shownPresses.asReadonly();

  /**
   * @param runtime - the flow
   * @param isOwn - whether an element is part of the panel
   */
  constructor(
    private readonly runtime: FlowRuntime,
    private readonly isOwn: (target: EventTarget | null) => boolean,
  ) {
    const { clock, events, input, options, transactions } = runtime;
    this.started = clock.now();
    const controlled = options.get('controlled');
    this.stops = [
      events.on('transaction', (transaction) => {
        this.committed(transaction);
      }),
      events.on('transactionFrame', (transaction) => {
        this.frame(transaction);
      }),
      // A controlled flow applies nothing, so no transaction is told. This is what it proposes to the application.
      transactions.intercept((changes, next, meta) => {
        if (controlled()) this.proposed({ ...changes, meta });
        next(changes);
      }),
      input.addGesture(this.watcher()),
      this.trace(),
      () => this.refresh?.(),
    ];
  }

  /** What the flow has written to its elements since the panel was opened. */
  get written(): Counts {
    return this.writes;
  }

  /** Forgets the transactions and the presses. */
  clear(): void {
    this.log.length = 0;
    this.shownLog.set([]);
    this.shownPresses.set([]);
  }

  /** Ends the recording. */
  stop(): void {
    for (const stop of this.stops) stop();
  }

  private now(): number {
    return this.runtime.clock.now() - this.started;
  }

  private committed(transaction: CommittedTransaction): void {
    const at = this.lastOf(transaction, ['running', 'taken back']);
    const live = this.log[at];
    // The commit comes at once after the last frame, or later without another one.
    if (live) this.log[at] = { ...live, transaction, state: 'committed', duration: this.now() - live.time };
    else this.add(transaction, 'committed', 0);
    this.changed();
  }

  private frame(transaction: Transaction): void {
    this.join(this.lastOf(transaction, ['running']), transaction, this.isLive(transaction) ? 'running' : 'taken back');
  }

  /** A rollback is told as a frame, or not at all, and its elements are free again before. */
  private isLive({ nodeChanges, edgeChanges }: Transaction): boolean {
    const id = (nodeChanges[0] ?? edgeChanges[0])?.id;
    return id === undefined || this.runtime.transactions.isLive(id);
  }

  private proposed(transaction: Transaction): void {
    const { live } = transaction.meta;
    const last = this.log.at(-1);
    // Nobody tells when the live transaction of a controlled flow ends, but the next one starts with a press.
    const [press] = this.shownPresses();
    const joins = live && last?.state === 'proposed' && last.key > (press?.key ?? 0);
    this.join(joins ? this.lastOf(transaction, ['proposed']) : -1, transaction, 'proposed');
  }

  /** Adds a frame to an entry, or starts one. */
  private join(at: number, transaction: Transaction, state: LogState): void {
    const entry = this.log[at];
    if (entry) {
      const { frames, time } = entry;
      this.log[at] = { ...entry, transaction, state, frames: frames + 1, duration: this.now() - time };
    } else this.add(transaction, state, transaction.meta.live ? 1 : 0);
    this.changed();
  }

  private lastOf({ meta }: Transaction, states: readonly LogState[]): number {
    const key = keyOf(meta);
    for (let at = this.log.length - 1; at >= 0; at -= 1) {
      const entry = this.log[at];
      if (entry && entry.frames > 0 && keyOf(entry.transaction.meta) === key)
        return states.includes(entry.state) ? at : -1;
    }
    return -1;
  }

  private add(transaction: Transaction, state: LogState, frames: number): void {
    this.log.push({ key: (this.keys += 1), transaction, state, frames, time: this.now(), duration: 0 });
    if (this.log.length > LOG_LIMIT) this.log.shift();
  }

  /** The panel follows a few times a second and not every frame. */
  private changed(): void {
    this.refresh ??= this.runtime.clock.timeout(() => {
      this.refresh = undefined;
      this.log.forEach((entry, at) => {
        if (entry.state === 'running' && !this.isLive(entry.transaction))
          this.log[at] = { ...entry, state: 'taken back' };
      });
      this.shownLog.set([...this.log].reverse());
    }, REFRESH);
  }

  /** A gesture that is asked first about every press and never wants it. */
  private watcher(): FlowGesture {
    return {
      name: `${ownGesture}${String((recorders += 1))}`,
      priority: Number.MAX_SAFE_INTEGER,
      alongside: '*',
      recognize: (sample) => {
        this.pressed(sample);
        return null;
      },
    };
  }

  /** The press on the panel whose decisions are not kept. */
  private ignored: number | undefined;

  private pressed({ pointerId, pointerType, button, target, event }: PointerSample): void {
    this.ignored = this.isOwn(event.target) ? pointerId : undefined;
    if (this.ignored !== undefined) return;
    const press: Press = {
      key: (this.keys += 1),
      time: this.now(),
      pointerId,
      pointer: pointerType === 'mouse' ? `mouse button ${String(button)}` : pointerType,
      target: targetOf(target),
      decisions: [],
    };
    this.shownPresses.update((presses) => [press, ...presses.slice(0, PRESS_LIMIT - 1)]);
  }

  /** Hears the debug log, where the arbiter tells in development what it decides, and the writer what it has written. */
  private trace(): Unregister {
    const { diagnostics } = this.runtime;
    const before = Object.getOwnPropertyDescriptor(diagnostics, 'log');
    const log = diagnostics.log.bind(diagnostics);
    let listening = true;
    const listen: typeof log = (topic, ...details) => {
      log(topic, ...details);
      if (!listening) return;
      if (topic === 'gesture') this.decided(details);
      else if (topic === 'written') this.wrote(details);
    };
    diagnostics.log = listen;
    return () => {
      listening = false;
      // Somebody who has wrapped it since still needs this one.
      if (Object.getOwnPropertyDescriptor(diagnostics, 'log')?.value !== listen) return;
      if (before) Object.defineProperty(diagnostics, 'log', before);
      else Reflect.deleteProperty(diagnostics, 'log');
    };
  }

  private wrote([nodes, edges]: readonly unknown[]): void {
    if (typeof nodes !== 'number' || typeof edges !== 'number' || nodes + edges === 0) return;
    this.writes = { nodes: this.writes.nodes + nodes, edges: this.writes.edges + edges };
  }

  private decided([gesture, what, pointerId]: readonly unknown[]): void {
    if (typeof gesture !== 'string' || typeof what !== 'string') return;
    if (gesture.startsWith(ownGesture) || pointerId === this.ignored) return;
    this.shownPresses.update((presses) => {
      const at = presses.findIndex((press) => press.pointerId === pointerId);
      return presses.map((press, index) =>
        index === at ? { ...press, decisions: [...press.decisions, { gesture, what }] } : press,
      );
    });
  }
}
