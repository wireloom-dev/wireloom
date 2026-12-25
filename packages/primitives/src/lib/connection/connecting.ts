import { Injector, inject, runInInjectionContext, untracked } from '@angular/core';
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
  FlowTransactions,
  HandleRegistry,
  SpatialService,
  ViewportState,
} from '../contracts';
import type { GestureSession, PointerSample } from '../types';
import { AutoPan } from '../utils/auto-pan';
import { injectOptionReader } from '../utils/option-reader';

type Step = SessionStep<ConnectState, ConnectEffect>;
type Context = Parameters<typeof connectSession.start>[1];

/** Whether two handles are one. */
export const isSame = (a: HandleRef, b: HandleRef | undefined): boolean =>
  a.nodeId === b?.nodeId && a.handleId === b.handleId && a.type === b.type;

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

  private readonly options = injectOptionReader(
    'connectionMode',
    'connectionRadius',
    'autoPanOnConnect',
    'autoPanSpeed',
  );

  /** Hears of a click on a handle that has begun and ended a connection first. */
  clicked?: (sample: PointerSample) => void;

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
        ...this.options(),
        // The input pipeline has waited for the threshold.
        connectionDragThreshold: 0,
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
  private moved = false;
  private over = false;
  declare isClick?: () => boolean;
  /** Keeps the end under the pointer while the viewport moves. */
  private readonly autoPan: AutoPan | undefined;

  constructor(
    private readonly flow: Connecting,
    step: Step,
    private readonly report: ConnectReport,
  ) {
    const { clickStart, drag } = step.state;
    this.state = step.state;
    this.from = clickStart ?? drag?.from;
    this.clicked = clickStart !== null;
    if (!this.clicked) {
      this.autoPan = new AutoPan(flow, (delta) => {
        this.tick(delta);
      });
    }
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
    this.moved = true;
    this.autoPan?.catchUp();
    this.step((state, context) => connectSession.move(state, sample, context));
  }

  /** The pointer came up, or something was clicked while the connection waits for its second click. */
  end(sample: PointerSample): void {
    this.autoPan?.catchUp();
    const { drag } = this.state;
    const { handle } = sample.target;
    this.step((state, context) => connectSession.end(state, sample, context), this.clicked ? handle : undefined);
    // For the browser that is a click, however far the pointer has been. It starts no connection if it was a drag.
    if (!drag || drag.reconnecting || !isSame(drag.from, handle)) return;
    this.isClick = () => true;
    if (!this.moved) this.flow.clicked?.(sample);
  }

  cancel(): void {
    this.step((state, context) => connectSession.cancel(state, context));
  }

  private tick(viewportDelta: Readonly<XYPosition>): void {
    const time = this.flow.clock.now();
    this.step((state, context) => connectSession.tick(state, { time, viewportDelta }, context));
  }

  private step(next: (state: ConnectState, context: Context) => Step, clicked?: HandleRef): void {
    if (this.over) return;
    const context = this.flow.context([this.from, clicked].filter((handle) => handle !== undefined));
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
      else if (!ends) this.autoPan?.pan(effect.velocity);
    }
  }

  /** Before the events of the end, so that a handler finds nothing to cancel. */
  private finish(): void {
    this.over = true;
    this.autoPan?.stop();
    this.flow.connection.setCancel(null);
    this.flow.running.delete(this);
    if (this.clicked) this.flow.connection.setClickStart(null);
  }
}
