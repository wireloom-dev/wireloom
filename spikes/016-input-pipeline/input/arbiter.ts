/** Gives each pointer to at most one gesture. No DOM, no Angular DI: the testable core. */
import { computed, signal } from '@angular/core';
import type { FlowModel } from '../flow/model';
import type { FlowClock } from './clock';
import type {
  FlowGesture,
  GestureClaim,
  GestureContext,
  GestureSession,
  InteractionState,
  PointerSample,
  WheelSample,
} from './types';

interface Candidate {
  readonly gesture: FlowGesture;
  readonly claim: GestureClaim;
}
interface Running {
  readonly gesture: FlowGesture;
  readonly session: GestureSession;
  readonly pointers: number[];
}
interface Tracked {
  down: PointerSample;
  last: PointerSample;
  pending: Candidate[];
  timers: (() => void)[];
  running: Running | null;
}

const compatible = (a: FlowGesture, b: FlowGesture) => a.alongside === '*' || a.alongside.includes(b.name);

export class Arbiter {
  private readonly tracked = new Map<number, Tracked>();
  private readonly sessions = signal<readonly { name: string; touch: boolean }[]>([]);
  private readonly down = signal(false);
  private swallow = false;
  private gestures: readonly FlowGesture[];
  /** The pipeline captures the pointer here: only once a session starts, so clicks keep their target. */
  onStart: (pointerId: number) => void = () => undefined;

  readonly state: InteractionState;

  constructor(
    private readonly flow: FlowModel,
    private readonly clock: FlowClock,
    gestures: readonly FlowGesture[],
  ) {
    // A later gesture with the same name replaces an earlier one.
    this.gestures = [...new Map(gestures.map((g) => [g.name, g])).values()].sort((a, b) => b.priority - a.priority);
    const active = computed(() => this.sessions().map((s) => s.name));
    const has = (...names: string[]) => computed(() => active().some((n) => names.includes(n)));
    this.state = {
      active,
      pointerDown: this.down.asReadonly(),
      dragging: has('node-drag', 'selection-drag'),
      connecting: has('connect'),
      selecting: has('marquee', 'lasso'),
      panning: computed(() => this.sessions().some((s) => s.name === 'pane-pan' && !s.touch)),
    };
  }

  pointer(sample: PointerSample): void {
    if (sample.type === 'down') return this.pointerDown(sample);
    const tracked = this.tracked.get(sample.pointerId);
    if (!tracked) return;
    tracked.last = sample;
    if (sample.type === 'move') {
      if (tracked.running) tracked.running.session.move(sample);
      else this.tryStart(tracked, sample);
      return;
    }
    this.release(sample.pointerId, sample);
  }

  wheel(sample: WheelSample): boolean {
    const running = this.runningList();
    for (const gesture of this.gestures) {
      if (!gesture.wheel || !running.every((r) => compatible(r.gesture, gesture))) continue;
      if (gesture.wheel(sample, this.context())) return true;
    }
    return false;
  }

  /** True once after a session ran: the native click that follows a drag is not a click. */
  takeClickSuppression(): boolean {
    const swallow = this.swallow;
    this.swallow = false;
    return swallow;
  }

  owns(pointerId: number): boolean {
    return !!this.tracked.get(pointerId)?.running;
  }

  isPending(pointerId: number): boolean {
    const tracked = this.tracked.get(pointerId);
    return !!tracked && !tracked.running && tracked.pending.length > 0;
  }

  cancel(pointerId: number): void {
    const tracked = this.tracked.get(pointerId);
    if (tracked) this.release(pointerId, { ...tracked.last, type: 'cancel' });
  }

  cancelAll(): void {
    for (const id of [...this.tracked.keys()]) this.cancel(id);
  }

  private pointerDown(sample: PointerSample): void {
    // A second button while a pointer is down does not start anything.
    if (this.tracked.has(sample.pointerId)) return;
    this.swallow = false;
    const tracked: Tracked = { down: sample, last: sample, pending: [], timers: [], running: null };
    this.tracked.set(sample.pointerId, tracked);
    this.down.set(true);
    const context = this.context();
    for (const gesture of this.gestures) {
      const claim = gesture.recognize?.(sample, context);
      if (!claim) continue;
      const candidate = { gesture, claim };
      if (!claim.threshold) {
        if (this.start(tracked, candidate, sample)) return;
        continue;
      }
      tracked.pending.push(candidate);
      if (claim.threshold.duration !== undefined) {
        tracked.timers.push(this.clock.delay(claim.threshold.duration, () => this.start(tracked, candidate, tracked.last)));
      }
    }
  }

  private tryStart(tracked: Tracked, sample: PointerSample): void {
    const distance = Math.hypot(sample.client.x - tracked.down.client.x, sample.client.y - tracked.down.client.y);
    for (const candidate of tracked.pending) {
      const threshold = candidate.claim.threshold?.distance;
      if (threshold !== undefined && distance > threshold && this.start(tracked, candidate, sample)) return;
    }
  }

  private start(tracked: Tracked, { gesture, claim }: Candidate, sample: PointerSample): boolean {
    if (tracked.running || !claim.start) return false;
    const taken = new Set([sample.pointerId, ...(claim.adopt ?? [])]);
    const running = this.runningList();
    const takes = (r: Running) => r.pointers.some((p) => taken.has(p)) || !(compatible(r.gesture, gesture) && compatible(gesture, r.gesture));
    const victims = running.filter(takes);
    if (victims.some((r) => !r.gesture.yieldsTo?.includes(gesture.name))) return false;
    for (const victim of victims) this.stop(victim);

    const session = claim.start(sample);
    const next: Running = { gesture, session, pointers: [...taken] };
    for (const id of taken) {
      const other = this.tracked.get(id);
      if (!other) continue;
      other.running = next;
      this.clearPending(other);
      this.onStart(id);
    }
    this.publish();
    // Apply the sample that crossed the threshold.
    if (sample.type === 'move') session.move(sample);
    return true;
  }

  private stop(running: Running): void {
    if (running.session.yield) running.session.yield();
    else running.session.cancel();
    for (const id of running.pointers) {
      const tracked = this.tracked.get(id);
      if (tracked) tracked.running = null;
    }
  }

  private release(pointerId: number, sample: PointerSample): void {
    const tracked = this.tracked.get(pointerId);
    if (!tracked) return;
    const { running, pending } = tracked;
    this.clearPending(tracked);
    this.tracked.delete(pointerId);
    this.down.set(this.tracked.size > 0);
    if (running) {
      this.swallow = true;
      if (sample.type === 'up') running.session.end(sample);
      else running.session.cancel();
      // A session over several pointers (pinch) ends with the first one that lifts.
      for (const id of running.pointers) {
        const other = this.tracked.get(id);
        if (other) other.running = null;
      }
      this.publish();
    } else if (sample.type === 'up') {
      pending.find((c) => c.claim.click)?.claim.click?.(sample);
    }
  }

  private clearPending(tracked: Tracked): void {
    tracked.timers.forEach((cancel) => cancel());
    tracked.timers = [];
    tracked.pending = [];
  }

  private runningList(): Running[] {
    return [...new Set([...this.tracked.values()].flatMap((t) => (t.running ? [t.running] : [])))];
  }

  private context(): GestureContext {
    return {
      flow: this.flow,
      clock: this.clock,
      pointers: [...this.tracked.values()].map((t) => t.last),
      running: this.runningList().map((r) => ({ name: r.gesture.name, pointers: r.pointers })),
    };
  }

  private publish(): void {
    const touch = (r: Running) => this.tracked.get(r.pointers[0] ?? -1)?.down.pointerType === 'touch';
    this.sessions.set(this.runningList().map((r) => ({ name: r.gesture.name, touch: touch(r) })));
  }
}
