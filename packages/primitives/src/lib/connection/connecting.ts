import { Injector, effect, inject, runInInjectionContext, signal, untracked, type EffectRef } from '@angular/core';
import {
  connectSession,
  type ConnectEffect,
  type ConnectEvent,
  type ConnectHandle,
  type ConnectInput,
  type ConnectState,
  type Connection,
  type HandleRef,
  type SessionStep,
  type XYPosition,
} from '@wireloom/kernel';
import {
  ConnectionState,
  FlowClock,
  FlowOptions,
  FlowTransactions,
  HandleRegistry,
  SpatialService,
  ViewportState,
} from '../contracts';
import type { GestureSession, PointerSample } from '../types';
import { noop } from '../utils/noop';

type Step = SessionStep<ConnectState, ConnectEffect>;
type Context = Parameters<typeof connectSession.start>[1];

/** Hears what happens to a connection, in the order it happens. */
export type ConnectReport = (event: ConnectEvent) => void;

/**
 * Runs the connect session of the kernel for the gestures: it gives the session the flow as it is and
 * carries out what it asks for.
 */
export class Connecting {
  readonly injector = inject(Injector);
  private readonly spatial = inject(SpatialService);
  private readonly handles = inject(HandleRegistry);
  private readonly transactions = inject(FlowTransactions);
  readonly viewport = inject(ViewportState);
  readonly connection = inject(ConnectionState);
  readonly clock = inject(FlowClock);

  private readonly options = inject(FlowOptions);
  private readonly connectionMode = this.options.get('connectionMode');
  private readonly connectionRadius = this.options.get('connectionRadius');
  private readonly autoPanOnConnect = this.options.get('autoPanOnConnect');
  private readonly autoPanSpeed = this.options.get('autoPanSpeed');

  /** What goes on: at most one that is dragged and one that waits for its second click. */
  readonly running = new Set<RunningConnection>();

  /** The handle as the application allows it, if it is rendered. */
  handle(ref: HandleRef): ConnectHandle | undefined {
    const descriptor = untracked(() => this.handles.handle(ref));
    if (!descriptor) return undefined;
    return untracked(() => ({
      nodeId: ref.nodeId,
      handleId: ref.handleId,
      type: ref.type,
      position: descriptor.position(),
      connectable: descriptor.connectable(),
      connectableStart: descriptor.connectableStart(),
      connectableEnd: descriptor.connectableEnd(),
    }));
  }

  /** Whether a connection may start like this. Changes nothing. */
  accepts(input: ConnectInput): boolean {
    return connectSession.start(input, this.context([])) !== null;
  }

  /**
   * Starts a connection. One that waits for its second click goes on waiting, as upstream.
   *
   * @param input - what starts it
   * @param report - hears of its events
   */
  begin(input: ConnectInput, report: ConnectReport): RunningConnection | null {
    const step = connectSession.start(input, this.context([]));
    return step && new RunningConnection(this, step, report);
  }

  /** Gives up what is going on, because the flow ends. */
  reset(): void {
    for (const connection of this.running) connection.cancel();
  }

  /** @param asked - the handles whose own check counts besides the one of the flow */
  context(asked: readonly HandleRef[]): Context {
    return untracked(() => ({
      viewport: this.viewport.viewport(),
      geometry: {
        // Read at every step: the index is up to date when it is read.
        nodes: this.spatial.nodeIndex,
        handle: (handle) => this.handle(handle),
        size: this.viewport.size(),
      },
      options: {
        connectionMode: this.connectionMode(),
        connectionRadius: this.connectionRadius(),
        // The input pipeline has waited for the threshold.
        connectionDragThreshold: 0,
        autoPanOnConnect: this.autoPanOnConnect(),
        autoPanSpeed: this.autoPanSpeed(),
        isValidConnection: (connection) => this.isAllowed(connection, asked),
      },
    }));
  }

  /** Asks the application: the handles first, then the guards of the flow. */
  private isAllowed(connection: Connection, asked: readonly HandleRef[]): boolean {
    return untracked(
      () =>
        runInInjectionContext(this.injector, () =>
          asked.every((handle) => this.handles.handle(handle)?.isValidConnection()?.(connection) ?? true),
        ) && this.transactions.canConnect(connection),
    );
  }
}

/** One connection, from its start to its end. After the end every call does nothing. */
export class RunningConnection implements GestureSession {
  private state: ConnectState;
  private readonly from: HandleRef | undefined;
  /** Whether it is made with two clicks. */
  private readonly clicked: boolean;
  private over = false;
  /** The viewport of the last step. */
  private seen: Context['viewport'] | null = null;
  private velocity: Readonly<XYPosition> | null = null;
  /** The frames of the auto-pan, and how many of them have moved the viewport. */
  private readonly frames = signal(0);
  private panned = 0;
  private cancelFrame = noop;
  private readonly following: EffectRef | undefined;

  constructor(
    private readonly flow: Connecting,
    step: Step,
    private readonly report: ConnectReport,
  ) {
    const { clickStart, drag } = step.state;
    this.state = step.state;
    this.from = clickStart ?? drag?.from;
    this.clicked = clickStart !== null;
    if (!this.clicked) this.following = this.followViewport();
    flow.running.add(this);
    flow.connection.setCancel(() => {
      this.cancel();
    });
    this.apply(step);
  }

  /** Whether it goes on. */
  get running(): boolean {
    return !this.over;
  }

  move(sample: PointerSample): void {
    this.autoPan(untracked(this.frames));
    this.step((state, context) => connectSession.move(state, sample, context));
  }

  /** The pointer came up, or something was clicked while the connection waits for its second click. */
  end(sample: PointerSample): void {
    this.autoPan(untracked(this.frames));
    const { handle } = this.clicked ? sample.target : {};
    this.step((state, context) => connectSession.end(state, sample, context), handle);
  }

  cancel(): void {
    this.step((state, context) => connectSession.cancel(state, context));
  }

  /**
   * Keeps the end under the pointer while the viewport moves: by the auto-pan, or by something else, such as
   * the wheel or the application. An effect, because the views run right after it: moved in a frame of the
   * clock, the viewport would be painted before the line, which would trail behind the pointer.
   */
  private followViewport(): EffectRef {
    return effect(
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
    const { velocity } = this;
    if (passed === 0 || !velocity) return;
    this.tick(this.flow.viewport.panBy({ x: velocity.x * passed, y: velocity.y * passed }));
  }

  private tick(viewportDelta: Readonly<XYPosition> = { x: 0, y: 0 }): void {
    const time = this.flow.clock.now();
    this.step((state, context) => connectSession.tick(state, { time, viewportDelta }, context));
  }

  private step(next: (state: ConnectState, context: Context) => Step, clicked?: HandleRef): void {
    if (this.over) return;
    const context = this.flow.context([this.from, clicked].filter((handle) => handle !== undefined));
    this.seen = context.viewport;
    this.apply(next(this.state, context));
  }

  /** Carries out a step. A handler it tells may cancel the connection, which is a step of its own. */
  private apply({ state, effects }: Step): void {
    const { connection } = this.flow;
    this.state = state;
    const ends = state.status === 'ended' || state.status === 'cancelled';
    if (ends) this.finish();
    else if (this.clicked) connection.setClickStart(state.clickStart);
    for (const effect of effects) {
      if (effect.type === 'connection') connection.set(effect.state);
      else if (effect.type === 'event') this.report(effect);
      else if (!ends) this.pan(effect.velocity);
    }
  }

  /** Before the events of the end, so that a handler finds nothing to cancel. */
  private finish(): void {
    this.over = true;
    this.pan(null);
    this.following?.destroy();
    this.flow.connection.setCancel(null);
    this.flow.running.delete(this);
    if (this.clicked) this.flow.connection.setClickStart(null);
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
