import { DestroyRef, inject, untracked } from '@angular/core';
import type { ConnectInput, Edge, HandleRef } from '@wireloom/kernel';
import { ConnectionState, EdgesState, FlowEvents, FlowOptions, InputPipeline } from '../contracts';
import {
  gesturePriorities,
  type FlowGesture,
  type FlowPart,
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

/**
 * Tells the application of a connection and writes its edge.
 *
 * @returns the report of one connection; the edge is the one of which an end is moved
 */
function injectReport(): (edge?: Edge) => ConnectReport {
  const events = inject(FlowEvents);
  const made = inject(MadeConnections);
  return (edge) =>
    ({ name, detail, sample }) => {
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
          break;
        case 'reconnectStart':
          if (event && edge) events.emit(name, { event, edge, handleType: detail.handleType });
          break;
        case 'reconnect':
          made.reconnect(detail.edgeId, detail.connection);
          break;
        case 'reconnectEnd':
          // The edge as it was: when it was reconnected, the flow has it under another id by now.
          if (edge) {
            const { handleType, connectionState } = detail;
            events.emit(name, { event, edge, handleType, connectionState });
          }
      }
    };
}

const isSame = (a: HandleRef, b: HandleRef | undefined): boolean =>
  a.nodeId === b?.nodeId && a.handleId === b.handleId && a.type === b.type;

const ended: GestureSession = { move: noop, end: noop, cancel: noop };

/** The claim of a connection that is dragged. With a distance of 0 the press begins it, as upstream. */
function claimOf(
  connecting: Connecting,
  input: ConnectInput,
  distance: number,
  report: ConnectReport,
): GestureClaim | null {
  if (!connecting.accepts(input)) return null;
  return {
    ...(distance > 0 && { threshold: { distance } }),
    start: () => connecting.begin(input, report) ?? ended,
  };
}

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
    return input && claimOf(this.connecting, input, untracked(this.threshold), this.report());
  }
}

/** The distance `wlReconnectAnchor` asks for. It puts it into the part; the type of the part has no field for it yet. */
function thresholdOf(part: FlowPart): number | undefined {
  const distance = 'dragThreshold' in part ? part.dragThreshold : undefined;
  return typeof distance === 'number' ? distance : undefined;
}

/** Dragging an anchor of an edge moves that end to another handle. The connection starts at the end that stays. */
export class Reconnect implements FlowGesture {
  readonly name = 'reconnect';
  readonly priority = gesturePriorities.reconnect;
  readonly alongside = ['wheel-zoom', 'wheel-pan'];
  private readonly connecting = inject(Connecting);
  private readonly edges = inject(EdgesState);
  private readonly report = injectReport();
  private readonly threshold = inject(FlowOptions).get('connectionDragThreshold');

  recognize(down: PointerSample): GestureClaim | null {
    const { part } = down.target;
    if (part.kind !== 'reconnect-anchor') return null;
    const edge = untracked(() => this.edges.edge(part.edgeId));
    // An anchor is enough: `edgesReconnectable` decides which anchors the kit draws. The edge itself has the last word.
    if (!edge || ![undefined, true, part.type].includes(edge.reconnectable)) return null;
    const fixedEnd = part.type === 'source' ? 'target' : 'source';
    const distance = thresholdOf(part) ?? untracked(this.threshold);
    return claimOf(this.connecting, { kind: 'reconnect', edge, fixedEnd, sample: down }, distance, this.report(edge));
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
    const connection = input && this.connecting.begin(input, this.report());
    this.pending = connection && { first: sample, connection };
  }

  /** Whether another finger drags a connection. */
  private isDragging(): boolean {
    return untracked(this.state.connection).inProgress;
  }
}
