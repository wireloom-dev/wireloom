import { DestroyRef, inject, untracked } from '@angular/core';
import type { ConnectInput, HandleRef } from '@wireloom/kernel';
import { ConnectionState, FlowEvents, FlowOptions, InputPipeline } from '../contracts';
import {
  gesturePriorities,
  type FlowGesture,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
} from '../types';
import { noop } from '../utils/noop';
import { Connecting, type ConnectReport, type RunningConnection } from './connecting';
import { MadeConnections } from './made-connections';

/** What starts a connection at the handle under a pointer. */
function inputOf(kind: 'drag' | 'click', sample: PointerSample, connecting: Connecting): ConnectInput | null {
  const handle = sample.target.handle && connecting.handle(sample.target.handle);
  return handle ? { kind, handle, sample } : null;
}

/** Tells the application of a new connection and adds its edge. */
function injectReport(): ConnectReport {
  const events = inject(FlowEvents);
  const made = inject(MadeConnections);
  return ({ name, detail, sample }) => {
    const event = (sample as PointerSample | null)?.event ?? null;
    switch (name) {
      case 'connectStart':
      case 'clickConnectStart':
        // A connection is only started by an input.
        if (event) events.emit(name, { ...detail, event });
        break;
      case 'connect':
        made.add(detail);
        break;
      case 'connectEnd':
      case 'clickConnectEnd':
        events.emit(name, { event, connectionState: detail });
    }
  };
}

const isSame = (a: HandleRef, b: HandleRef | undefined): boolean =>
  a.nodeId === b?.nodeId && a.handleId === b.handleId && a.type === b.type;

const ended: GestureSession = { move: noop, end: noop, cancel: noop };

/** Dragging from a handle makes a connection. */
export class Connect implements FlowGesture {
  readonly name = 'connect';
  readonly priority = gesturePriorities.connect;
  // It yields to nothing, so a second finger does not end it.
  readonly alongside = ['wheel-zoom', 'wheel-pan'];
  private readonly connecting = inject(Connecting);
  private readonly report = injectReport();
  private readonly threshold = inject(FlowOptions).get('connectionDragThreshold');

  recognize(down: PointerSample): GestureClaim | null {
    const input = inputOf('drag', down, this.connecting);
    if (!input || !this.connecting.accepts(input)) return null;
    const distance = untracked(this.threshold);
    return {
      // With 0 the press begins the connection, as upstream.
      ...(distance > 0 && { threshold: { distance } }),
      start: () => this.connecting.begin(input, this.report) ?? ended,
    };
  }
}

/** A click on a handle and a click on another one make a connection. */
export class ClickConnect implements FlowGesture {
  readonly name = 'click-connect';
  readonly priority = gesturePriorities['click-connect'];
  private readonly connecting = inject(Connecting);
  private readonly state = inject(ConnectionState);
  private readonly report = injectReport();
  private readonly connectOnClick = inject(FlowOptions).get('connectOnClick');
  /** The first click, and the connection that waits for the second one. */
  private pending: { readonly first: PointerSample; readonly connection: RunningConnection } | null = null;

  constructor() {
    // A click on the pane is no press of this gesture: the pane pans and selects as always.
    const pipeline = inject(InputPipeline);
    const destroyRef = inject(DestroyRef);
    // A flow without a pane reports the clicks beside its nodes as its own.
    for (const kind of ['pane', 'root'] as const) {
      const stop = pipeline.onTarget(kind, 'click', ({ target, event }) => {
        if (this.pending && !this.isDragging()) this.pending.connection.end({ ...this.pending.first, target, event });
      });
      destroyRef.onDestroy(stop);
    }
  }

  recognize(down: PointerSample): GestureClaim | null {
    const { handle } = down.target;
    if (down.button !== 0 || !handle || !untracked(this.connectOnClick)) return null;
    return {
      click: (sample) => {
        // With a large threshold for drags the pointer can have left the handle.
        if (isSame(handle, sample.target.handle)) this.click(sample);
      },
    };
  }

  private click(sample: PointerSample): void {
    if (this.isDragging()) return;
    if (this.pending?.connection.running) {
      this.pending.connection.end(sample);
      return;
    }
    const input = inputOf('click', sample, this.connecting);
    const connection = input && this.connecting.begin(input, this.report);
    this.pending = connection && { first: sample, connection };
  }

  /** Whether another finger drags a connection. */
  private isDragging(): boolean {
    return untracked(this.state.connection).inProgress;
  }
}
