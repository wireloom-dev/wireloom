import type { FlowClock } from '../contracts';
import type {
  FlowGesture,
  GestureClaim,
  GestureContext,
  GestureSession,
  PointerSample,
  TargetEvent,
  Unregister,
  WheelSample,
} from '../types';
import type { DefaultInteractionState } from './default-interaction-state';

/** What the arbiter needs from the pipeline. */
export interface ArbiterHost {
  /** The gestures in force, the highest priority first. */
  gestures(): readonly FlowGesture[];
  /** Whether the declared rules let a gesture ask for a press, a wheel or a double click here. */
  admits(gesture: FlowGesture, input: PointerSample | WheelSample | TargetEvent): boolean;
  /** A session owns the pointer from now on. */
  captured(pointerId: number): void;
  /** Nobody owns the pointer any more, although it may still be down. */
  released(pointerId: number): void;
}

declare const ngDevMode: unknown;

interface Candidate {
  readonly gesture: FlowGesture;
  readonly claim: GestureClaim;
}

interface Running {
  readonly gesture: FlowGesture;
  readonly session: GestureSession;
  /** The owned pointers that are down. */
  readonly pointers: Set<number>;
  readonly touch: boolean;
}

/** A pointer that is down. */
interface Tracked {
  readonly down: PointerSample;
  last: PointerSample;
  /** The claims that wait for their threshold, the highest priority first. */
  pending: readonly Candidate[];
  timers: readonly Unregister[];
  running: Running | null;
  /** Whether a session has owned it: its release is no click. */
  used: boolean;
}

const names = (gesture: FlowGesture, other: FlowGesture): boolean =>
  gesture.alongside === '*' || (gesture.alongside?.includes(other.name) ?? false);

/**
 * Gives each pointer to at most one gesture. It knows no element and no event of the browser.
 *
 * The rules between two gestures (ADR-0025):
 *
 * - Pending claims compete. The first to cross its threshold wins, and of several that cross it with
 *   one sample the one with the highest priority.
 * - Two gestures run at once only when each names the other in `alongside`. A wheel or a double click
 *   has to be named by every gesture that runs.
 * - A gesture takes a pointer from a running one only when that one names it in `yieldsTo`, as a pinch
 *   does with a pan and a node drag. A connection yields to nothing, so a second finger does not end it.
 * - A pointer that comes up before a threshold is a click of the claim with the highest priority.
 */
export class GestureArbiter {
  /** Development only: who asked for a press, who got it and why. */
  declare trace?: (what: string, gesture: string, pointerId: number) => void;
  private readonly tracked = new Map<number, Tracked>();
  private readonly sessions = new Set<Running>();
  private afterGesture = false;

  constructor(
    private readonly clock: FlowClock,
    private readonly state: DefaultInteractionState,
    private readonly host: ArbiterHost,
  ) {}

  /** Whether the last press became a gesture. The click and the menu that follow it are none. */
  get endedGesture(): boolean {
    return this.afterGesture;
  }

  /** Whether any gesture runs. */
  get busy(): boolean {
    return this.sessions.size > 0;
  }

  /** The sample a pointer went down with, if it is down. */
  pressOf(pointerId: number): PointerSample | undefined {
    return this.tracked.get(pointerId)?.down;
  }

  /** Whether a session owns the pointer. */
  owns(pointerId: number): boolean {
    return Boolean(this.tracked.get(pointerId)?.running);
  }

  /** Whether a claim waits for the pointer. */
  isPending(pointerId: number): boolean {
    return (this.tracked.get(pointerId)?.pending.length ?? 0) > 0;
  }

  /** A press begins, perhaps one the flow does not get: the click that follows is not the one after a drag. */
  newPress(): void {
    if (this.tracked.size === 0) this.afterGesture = false;
  }

  down(sample: PointerSample): void {
    // The same pointer cannot go down twice, so its release was missed.
    this.lose(sample.pointerId);
    this.newPress();
    const tracked: Tracked = { down: sample, last: sample, pending: [], timers: [], running: null, used: false };
    this.tracked.set(sample.pointerId, tracked);
    this.publish();
    const context = this.context();
    for (const gesture of this.host.gestures()) {
      if (!gesture.recognize || !this.host.admits(gesture, sample)) continue;
      const claim = gesture.recognize(sample, context);
      if (!claim) continue;
      if (ngDevMode) this.trace?.('claims', gesture.name, sample.pointerId);
      const candidate: Candidate = { gesture, claim };
      if (claim.start && !claim.threshold) {
        if (this.start(tracked, candidate, sample)) return;
        continue;
      }
      tracked.pending = [...tracked.pending, candidate];
      claim.pressed?.();
      if (claim.threshold?.duration !== undefined) {
        const hold = (): void => {
          if (tracked.pending.includes(candidate)) this.start(tracked, candidate, tracked.last);
        };
        tracked.timers = [...tracked.timers, this.clock.timeout(hold, claim.threshold.duration)];
      }
    }
  }

  move(sample: PointerSample): void {
    const tracked = this.tracked.get(sample.pointerId);
    if (!tracked) return;
    tracked.last = sample;
    if (tracked.running) {
      tracked.running.session.move(sample);
      return;
    }
    const distance = Math.hypot(sample.client.x - tracked.down.client.x, sample.client.y - tracked.down.client.y);
    for (const candidate of tracked.pending) {
      const limit = candidate.claim.threshold?.distance;
      if (limit === undefined || distance <= limit) continue;
      if (this.start(tracked, candidate, sample)) {
        // The sample that crossed the threshold is the first one of the session. Starting may have ended it.
        this.tracked.get(sample.pointerId)?.running?.session.move(sample);
        return;
      }
      // A claim for clicks only, or a gesture that may not run now: this press is no click any more.
      tracked.pending = tracked.pending.filter((other) => other !== candidate);
    }
  }

  up(sample: PointerSample): void {
    const tracked = this.tracked.get(sample.pointerId);
    if (!tracked) return;
    const { running } = tracked;
    const clicked = tracked.pending.find(({ claim }) => 'click' in claim);
    this.forget(sample.pointerId);
    if (running) {
      this.afterGesture = true;
      if (running.pointers.size > 0) running.session.move(sample);
      else {
        this.finish(running, sample.pointerId, () => {
          running.session.end(sample);
        });
        this.afterGesture = !running.session.isClick?.();
      }
    } else {
      this.afterGesture ||= tracked.used;
      if (clicked?.claim.click?.(sample) === true) this.afterGesture = true;
    }
    this.host.released(sample.pointerId);
    this.publish();
  }

  /** The browser took the pointer, or its release was missed. */
  lose(pointerId: number): void {
    const tracked = this.tracked.get(pointerId);
    if (!tracked) return;
    if (tracked.running) this.cancel(tracked.running, pointerId);
    // The browser still makes a click of the release.
    this.afterGesture ||= tracked.used;
    this.forget(pointerId);
    this.host.released(pointerId);
    this.publish();
  }

  /** Takes the pointer from the gestures the predicate names, because what they are about is gone. */
  drop(pointerId: number, about: (gesture: FlowGesture) => boolean): void {
    const tracked = this.tracked.get(pointerId);
    if (!tracked) return;
    tracked.pending = tracked.pending.filter(({ gesture }) => !about(gesture));
    if (tracked.running && about(tracked.running.gesture)) this.cancel(tracked.running, pointerId);
  }

  /** Ends everything a gesture does, because it is taken out of the flow. */
  dropGesture(gesture: FlowGesture): void {
    for (const pointerId of [...this.tracked.keys()]) this.drop(pointerId, (other) => other === gesture);
  }

  /** Ends everything. */
  loseAll(): void {
    for (const pointerId of [...this.tracked.keys()]) this.lose(pointerId);
  }

  wheel(sample: WheelSample): boolean {
    return this.offer(sample, (gesture, context) => gesture.wheel?.(sample, context) ?? false);
  }

  doubleClick(event: TargetEvent): boolean {
    return this.offer(event, (gesture, context) => gesture.doubleClick?.(event, context) ?? false);
  }

  /** Asks the gestures that may run now, by priority, until one consumes the input. */
  private offer(
    input: WheelSample | TargetEvent,
    ask: (gesture: FlowGesture, context: GestureContext) => boolean,
  ): boolean {
    const context = this.context();
    return this.host
      .gestures()
      .some(
        (gesture) =>
          [...this.sessions].every((running) => names(running.gesture, gesture)) &&
          this.host.admits(gesture, input) &&
          ask(gesture, context),
      );
  }

  private start(tracked: Tracked, { gesture, claim }: Candidate, sample: PointerSample): boolean {
    if (!claim.start) return false;
    const wanted = new Set([sample.pointerId, ...(claim.adopt ?? [])].filter((id) => this.tracked.has(id)));
    const inTheWay = [...this.sessions].filter(
      (running) =>
        [...running.pointers].some((id) => wanted.has(id)) ||
        !(names(running.gesture, gesture) && names(gesture, running.gesture)),
    );
    if (inTheWay.some((running) => !running.gesture.yieldsTo?.includes(gesture.name))) {
      if (ngDevMode) this.trace?.('has to wait for the gesture that runs', gesture.name, sample.pointerId);
      return false;
    }
    if (ngDevMode) this.trace?.('starts', gesture.name, sample.pointerId);
    for (const running of inTheWay) {
      if (ngDevMode) this.trace?.('gives way', running.gesture.name, sample.pointerId);
      this.finish(running, sample.pointerId, () => {
        if (running.session.yield) running.session.yield();
        else running.session.cancel();
      });
    }

    const touch = tracked.down.pointerType === 'touch';
    const owned = [...wanted].flatMap((id) => this.tracked.get(id) ?? []);
    for (const pointer of owned) {
      this.clearPending(pointer);
      pointer.used = true;
    }
    // Before the session starts, so a handler of its first event sees the gesture run.
    this.publish([{ gesture, touch }]);
    try {
      const running: Running = { gesture, session: claim.start(sample), pointers: wanted, touch };
      this.sessions.add(running);
      for (const pointer of owned) pointer.running = running;
      for (const id of wanted) this.host.captured(id);
    } finally {
      this.publish();
    }
    return true;
  }

  private cancel(running: Running, pointerId: number): void {
    this.finish(running, pointerId, () => {
      running.session.cancel();
    });
  }

  /** Takes a session out before it hears about it, so nothing it does can reach it again. */
  private finish(running: Running, pointerId: number, tell: () => void): void {
    this.sessions.delete(running);
    if (ngDevMode) this.trace?.('ends', running.gesture.name, pointerId);
    for (const id of running.pointers) {
      const tracked = this.tracked.get(id);
      if (tracked) tracked.running = null;
      this.host.released(id);
    }
    try {
      tell();
    } finally {
      this.publish();
    }
  }

  private forget(pointerId: number): void {
    const tracked = this.tracked.get(pointerId);
    if (!tracked) return;
    this.clearPending(tracked);
    tracked.running?.pointers.delete(pointerId);
    this.tracked.delete(pointerId);
  }

  private clearPending(tracked: Tracked): void {
    for (const stop of tracked.timers) stop();
    tracked.timers = [];
    tracked.pending = [];
  }

  private context(): GestureContext {
    return {
      pointers: [...this.tracked.values()].map(({ last }) => last),
      running: [...this.sessions].map(({ gesture, pointers }) => ({ name: gesture.name, pointers: [...pointers] })),
    };
  }

  private publish(starting: readonly Pick<Running, 'gesture' | 'touch'>[] = []): void {
    this.state.update(
      [...this.sessions, ...starting].map(({ gesture, touch }) => ({ name: gesture.name, touch })),
      this.tracked.size > 0,
    );
  }
}
