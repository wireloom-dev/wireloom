/*
 * The connect session: dragging from a handle, clicking two handles, and moving one end of an edge.
 * Ported from xyflow packages/system/src/xyhandle/XYHandle.ts and, in packages/react/src,
 * components/Handle/index.tsx, components/EdgeWrapper/EdgeUpdateAnchors.tsx and
 * container/Pane/index.tsx at 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { pointToRendererPoint, rendererPointToPoint } from '../../geometry/index.js';
import type { ConnectingEdge } from '../../graph/index.js';
import {
  initialConnection,
  oppositePosition,
  type Connection,
  type ConnectionInProgress,
  type ConnectionMode,
  type ConnectionState,
  type Dimensions,
  type FinalConnectionState,
  type HandleBounds,
  type HandleRef,
  type HandleType,
  type InternalNode,
  type NoConnection,
  type Node,
  type OnConnectStartParams,
  type PointerSample,
  type Transform,
  type Viewport,
  type XYPosition,
} from '../../model/index.js';
import { getClosestHandle, type SpatialIndex } from '../../spatial/index.js';
import { calcAutoPan } from '../../viewport/index.js';
import type {
  AutoPanEffect,
  ConnectionEffect,
  EventEffect,
  SessionContext,
  SessionProtocol,
  SessionStep,
} from '../session/index.js';
import { centerOf, findHandle } from './find-handle.js';
import { connectionBetween, isConnectionValid, type ConnectHandle } from './validity.js';

/** An edge of which one end is being moved. */
export type ReconnectingEdge = Readonly<{
  edge: ConnectingEdge;
  /** The end of the edge that stays. The connection starts at its handle. */
  fixedEnd: HandleType;
}>;

/** What starts a connect session. */
export type ConnectInput = Readonly<{ sample: PointerSample }> &
  Readonly<
    | { /** A handle was pressed. */ kind: 'drag'; handle: ConnectHandle }
    | {
        /** A handle was clicked; the next click on a handle ends the connection. */ kind: 'click';
        handle: ConnectHandle;
      }
    | ({ /** One end of an edge was pressed. */ kind: 'reconnect' } & ReconnectingEdge)
  >;

/** What a connect session asks about the flow. */
export type ConnectGeometry = Readonly<{
  /** Every node, with entries as `getNodeEntry` makes them. */
  nodes: SpatialIndex<InternalNode>;
  /** What the application allows a handle. `undefined`: it is not rendered, and nothing can end there. */
  handle: (handle: HandleRef) => ConnectHandle | undefined;
  /** The size of the pane, for auto-pan. */
  size: Readonly<Dimensions>;
}>;

/** The options a connect session reads, named as those of the flow. */
export type ConnectOptions = Readonly<{
  /** Counts as it was when the session started. */
  connectionMode: ConnectionMode;
  /** How far from the pointer a handle is found, in flow units. */
  connectionRadius: number;
  /** How far the pointer moves before the connection begins, in screen pixels. With 0 the press begins it. */
  connectionDragThreshold: number;
  autoPanOnConnect: boolean;
  autoPanSpeed: number;
  /** The check of the application. */
  isValidConnection?: ((connection: Connection) => boolean) | undefined;
}>;

/** The part of a connect state that follows a pressed pointer. */
export type ConnectDrag = Readonly<{
  /** The input that started the session. The start event carries it, as upstream. */
  press: PointerSample;
  /** The handle the connection starts at; for a reconnect the end that stays. */
  from: HandleRef;
  reconnecting: ReconnectingEdge | null;
  /** The connection as it was at the press. */
  origin: ConnectionInProgress<Node>;
  /** Where the connection ends relative to the pane, in screen pixels. */
  end: Readonly<XYPosition>;
  /** What letting go now would connect. */
  result: Connection | null;
  /** The velocity last asked for. */
  autoPan: Readonly<XYPosition> | null;
}>;

/**
 * The state of a connect session. A `pending` state has either a `drag`, whose pointer has not passed
 * the threshold, or a `clickStart`, which awaits the second click.
 */
export type ConnectState = Readonly<{ connectionMode: ConnectionMode }> &
  Readonly<
    | { status: 'pending'; connection: Readonly<NoConnection>; clickStart: null; drag: ConnectDrag }
    | { status: 'pending'; connection: Readonly<NoConnection>; clickStart: HandleRef; drag: null }
    | { status: 'active'; connection: ConnectionInProgress<Node>; clickStart: null; drag: ConnectDrag }
    | { status: 'ended' | 'cancelled'; connection: Readonly<NoConnection>; clickStart: null; drag: null }
  >;

/**
 * What happened, under the names of the outputs. `connect` and `reconnect` say what the user
 * connected; the session adds and changes no edge. A reconnect starts and ends a connection as well,
 * as upstream.
 */
export type ConnectEvent =
  | EventEffect<'connectStart' | 'clickConnectStart', OnConnectStartParams>
  | EventEffect<'connect', Connection>
  | EventEffect<'connectEnd' | 'clickConnectEnd', FinalConnectionState<Node>>
  | EventEffect<'reconnectStart', Readonly<{ edgeId: string; handleType: HandleType }>>
  | EventEffect<'reconnect', Readonly<{ edgeId: string; connection: Connection }>>
  | EventEffect<
      'reconnectEnd',
      Readonly<{ edgeId: string; handleType: HandleType; connectionState: FinalConnectionState<Node> }>
    >;

/** Everything a connect session asks of the runtime. */
export type ConnectEffect = ConnectionEffect | AutoPanEffect | ConnectEvent;

type Context = SessionContext<ConnectGeometry, ConnectOptions>;
type Step = SessionStep<ConnectState, ConnectEffect>;
type Active = Extract<ConnectState, { status: 'active' }>;

const rest = (state: ConnectState): Step => ({ state, effects: [] });

const over = ({ connectionMode }: ConnectState, status: 'ended' | 'cancelled'): ConnectState => ({
  status,
  connectionMode,
  connection: initialConnection,
  clickStart: null,
  drag: null,
});

const transformOf = ({ x, y, zoom }: Readonly<Viewport>): Transform => [x, y, zoom];

const isSamePoint = (a: Readonly<XYPosition> | null, b: Readonly<XYPosition> | null): boolean =>
  a?.x === b?.x && a?.y === b?.y;

const startParams = ({ nodeId, handleId, type }: HandleRef): OnConnectStartParams => ({
  nodeId,
  handleId,
  handleType: type,
});

/** The state an end event carries. A side counts only where there is a handle. */
function finalState(connection: Readonly<ConnectionState<Node>>): FinalConnectionState<Node> {
  const { inProgress, toPosition, ...state } = connection;
  return { ...state, toPosition: inProgress && state.toHandle ? toPosition : null } as FinalConnectionState<Node>;
}

/** The handle that stays while the other end of an edge is moved. The flags of a handle do not hold it back. */
const fixedHandle = ({ edge, fixedEnd }: ReconnectingEdge): ConnectHandle =>
  fixedEnd === 'source'
    ? { nodeId: edge.source, handleId: edge.sourceHandle ?? null, type: fixedEnd }
    : { nodeId: edge.target, handleId: edge.targetHandle ?? null, type: fixedEnd };

/** The connection with its ends where they are now: at the start handle, and at `end` on the screen. */
function place(
  connection: ConnectionInProgress<Node>,
  end: Readonly<XYPosition>,
  { geometry, viewport }: Context,
): ConnectionInProgress<Node> {
  // Without its node the connection goes on from where it was, as upstream.
  const node = geometry.nodes.get(connection.fromNode.id)?.value;
  const from = node ? centerOf(node, connection.fromHandle) : connection.from;
  const to = pointToRendererPoint(end, transformOf(viewport));
  return isSamePoint(from, connection.from) && isSamePoint(to, connection.to)
    ? connection
    : { ...connection, from, to };
}

/** Adds the auto-pan request to a step when the velocity is not the one asked for before. */
function requestAutoPan(state: Active, effects: readonly ConnectEffect[], { geometry, options }: Context): Step {
  const [x, y] = options.autoPanOnConnect
    ? calcAutoPan(state.connection.pointer, geometry.size, options.autoPanSpeed)
    : [0, 0];
  const velocity = x === 0 && y === 0 ? null : { x, y };
  if (isSamePoint(velocity, state.drag.autoPan)) return { state, effects };
  return {
    state: { ...state, drag: { ...state.drag, autoPan: velocity } },
    effects: [...effects, { type: 'autoPan', velocity }],
  };
}

function begin(
  drag: ConnectDrag,
  connectionMode: ConnectionMode,
  context: Context,
): SessionStep<Active, ConnectEffect> {
  const { from, press: sample, reconnecting } = drag;
  // The viewport can have moved since the press.
  const connection = place(drag.origin, drag.end, context);
  const effects: ConnectEffect[] = [{ type: 'connection', state: connection }];
  if (reconnecting) {
    const detail = { edgeId: reconnecting.edge.id, handleType: reconnecting.fixedEnd };
    effects.push({ type: 'event', name: 'reconnectStart', detail, sample });
  }
  effects.push({ type: 'event', name: 'connectStart', detail: startParams(from), sample });
  return { state: { status: 'active', connectionMode, connection, clickStart: null, drag }, effects };
}

/** The measured handle an end means and its node, with the centre of the handle as its position. */
function measuredEnd(
  { nodes }: ConnectGeometry,
  to: HandleRef,
  connectionMode: ConnectionMode,
): { node: InternalNode; handle: HandleBounds } | null {
  const node = nodes.get(to.nodeId)?.value;
  const handle = node && findHandle(node, to, connectionMode);
  return handle ? { node, handle: { ...handle, ...centerOf(node, handle) } } : null;
}

/** Looks for the end of the connection at the pointer. */
function follow(state: Active, sample: PointerSample, context: Context): Step {
  const { connectionMode, connection: previous, drag } = state;
  const { geometry, options, viewport } = context;
  const transform = transformOf(viewport);
  const pointer = { ...sample.container };
  const closest = getClosestHandle(
    geometry.nodes,
    pointToRendererPoint(pointer, transform),
    options.connectionRadius,
    drag.origin.fromHandle,
  );
  // The handle under the pointer wins, because the centre of another one can be closer.
  const hit =
    sample.target.handle ?? (closest && { nodeId: closest.nodeId, handleId: closest.id ?? null, type: closest.type });
  const to = hit && geometry.handle(hit);
  const isAccepted =
    !!to && isConnectionValid(drag.from, to, { connectionMode, isValidConnection: options.isValidConnection });
  const measured = to ? measuredEnd(geometry, to, connectionMode) : null;
  const snapped = isAccepted ? measured?.handle : undefined;
  const end = snapped ? rendererPointToPoint(snapped, transform) : pointer;
  const next: ConnectionInProgress<Node> = {
    ...previous,
    // As upstream, a refused handle counts only when one is within the radius.
    isValid: isAccepted || (closest ? false : null),
    toHandle: measured?.handle ?? null,
    toPosition: snapped?.position ?? oppositePosition[drag.origin.fromPosition],
    toNode: measured?.node ?? null,
    pointer,
  };
  const connection = place(next, end, context);
  const result = isAccepted ? connectionBetween(drag.from, to) : null;
  return requestAutoPan(
    { ...state, connection, drag: { ...drag, end, result } },
    [{ type: 'connection', state: connection }],
    context,
  );
}

/** Ends a connection in progress, with what it connects or without. */
function finish(
  state: Active,
  status: 'ended' | 'cancelled',
  result: Connection | null,
  sample: PointerSample | null,
  context: Context,
): Step {
  const { autoPan, end, reconnecting } = state.drag;
  const connectionState = finalState(place(state.connection, end, context));
  const effects: ConnectEffect[] = [];
  if (result) {
    effects.push(
      reconnecting
        ? { type: 'event', name: 'reconnect', detail: { edgeId: reconnecting.edge.id, connection: result }, sample }
        : { type: 'event', name: 'connect', detail: result, sample },
    );
  }
  effects.push({ type: 'event', name: 'connectEnd', detail: connectionState, sample });
  if (reconnecting) {
    const detail = { edgeId: reconnecting.edge.id, handleType: reconnecting.fixedEnd, connectionState };
    effects.push({ type: 'event', name: 'reconnectEnd', detail, sample });
  }
  effects.push({ type: 'connection', state: initialConnection });
  if (autoPan) effects.push({ type: 'autoPan', velocity: null });
  return { state: over(state, status), effects };
}

/** Ends a connection made with clicks. Its events carry no connection state, as upstream. */
function finishClick(
  state: ConnectState,
  status: 'ended' | 'cancelled',
  result: Connection | null,
  sample: PointerSample | null,
): Step {
  const effects: ConnectEffect[] = [];
  if (result) effects.push({ type: 'event', name: 'connect', detail: result, sample });
  effects.push({ type: 'event', name: 'clickConnectEnd', detail: finalState(initialConnection), sample });
  return { state: over(state, status), effects };
}

/**
 * The connect session. Dragging from a handle, connecting with two clicks and moving one end of an
 * edge are three ways to start it; the rules are the same.
 *
 * - **Drag and reconnect.** The usual calls. Samples of another pointer change nothing. Call `tick`
 *   whenever the viewport moved, also when something other than auto-pan moved it: the end of the
 *   connection stays under the pointer, and the handle it found stays until the next `move`.
 * - **Two clicks.** Call `end` with every later click and look at the status: a click on a handle ends
 *   the connection, one on the pane cancels it, one on a node or an edge leaves it pending. Do not
 *   pass clicks on a panel or on the selection box, which are neither. Panning and dragging are not
 *   clicks; `move` and `tick` leave the connection as it is.
 *
 * @example
 * ```ts
 * const started = connectSession.start({ kind: 'drag', handle, sample }, context);
 * if (started) {
 *   const moved = connectSession.move(started.state, nextSample, context);
 *   const { effects } = connectSession.end(moved.state, lastSample, context);
 *   const made = effects.find((effect) => effect.type === 'event' && effect.name === 'connect');
 * }
 * ```
 */
export const connectSession: SessionProtocol<
  ConnectInput,
  ConnectState,
  ConnectGeometry,
  ConnectOptions,
  ConnectEffect,
  PointerSample
> = {
  start: (input, context) => {
    const { geometry, options, viewport } = context;
    const { sample } = input;
    const { connectionMode } = options;
    if (sample.button !== 0) return null;
    const handle = input.kind === 'reconnect' ? fixedHandle(input) : input.handle;
    if (handle.connectable === false || handle.connectableStart === false) return null;
    const from: HandleRef = { nodeId: handle.nodeId, handleId: handle.handleId, type: handle.type };

    if (input.kind === 'click') {
      return {
        state: { status: 'pending', connectionMode, connection: initialConnection, clickStart: from, drag: null },
        effects: [{ type: 'event', name: 'clickConnectStart', detail: startParams(from), sample }],
      };
    }

    const node = geometry.nodes.get(from.nodeId)?.value;
    const measured = node && findHandle(node, from, connectionMode);
    if (!measured) return null;
    const position = handle.position ?? measured.position;
    const fromHandle: HandleBounds = { ...measured, nodeId: from.nodeId, type: from.type, position };
    const pointer = { ...sample.container };
    const origin: ConnectionInProgress<Node> = {
      inProgress: true,
      isValid: null,
      from: centerOf(node, fromHandle),
      fromHandle,
      fromPosition: position,
      fromNode: node,
      to: pointToRendererPoint(pointer, transformOf(viewport)),
      toHandle: null,
      toPosition: oppositePosition[position],
      toNode: null,
      pointer,
    };
    const reconnecting = input.kind === 'reconnect' ? { edge: input.edge, fixedEnd: input.fixedEnd } : null;
    const drag: ConnectDrag = { press: sample, from, reconnecting, origin, end: pointer, result: null, autoPan: null };
    if (options.connectionDragThreshold === 0) return begin(drag, connectionMode, context);
    return rest({ status: 'pending', connectionMode, connection: initialConnection, clickStart: null, drag });
  },

  move: (state, sample, context) => {
    const { connectionMode, drag } = state;
    if (drag?.press.pointerId !== sample.pointerId) return rest(state);
    if (state.status === 'active') return follow(state, sample, context);
    const threshold = context.options.connectionDragThreshold;
    const x = sample.client.x - drag.press.client.x;
    const y = sample.client.y - drag.press.client.y;
    if (x * x + y * y <= threshold * threshold) return rest(state);
    const begun = begin(drag, connectionMode, context);
    const followed = follow(begun.state, sample, context);
    return { state: followed.state, effects: [...begun.effects, ...followed.effects] };
  },

  end: (state, sample, context) => {
    if (state.clickStart) {
      const { handle, nodeId, edgeId } = sample.target;
      if (!handle) {
        const isPane = nodeId === undefined && edgeId === undefined;
        return isPane ? finishClick(state, 'cancelled', null, sample) : rest(state);
      }
      const to = context.geometry.handle(handle);
      const { connectionMode, clickStart } = state;
      const { isValidConnection } = context.options;
      const isAccepted = !!to && isConnectionValid(clickStart, to, { connectionMode, isValidConnection });
      return finishClick(state, 'ended', isAccepted ? connectionBetween(clickStart, to) : null, sample);
    }
    if (sample.pointerId !== state.drag?.press.pointerId) return rest(state);
    // What the last move found counts, not where the pointer went up, as upstream.
    return state.status === 'active'
      ? finish(state, 'ended', state.drag.result, sample, context)
      : rest(over(state, 'ended'));
  },

  cancel: (state, context) => {
    if (state.status === 'active') return finish(state, 'cancelled', null, null, context);
    if (state.clickStart) return finishClick(state, 'cancelled', null, null);
    return rest(state.status === 'pending' ? over(state, 'cancelled') : state);
  },

  tick: (state, _tick, context) => {
    if (state.status !== 'active') return rest(state);
    const connection = place(state.connection, state.drag.end, context);
    const effects: ConnectEffect[] = connection === state.connection ? [] : [{ type: 'connection', state: connection }];
    return requestAutoPan({ ...state, connection }, effects, context);
  },
};
