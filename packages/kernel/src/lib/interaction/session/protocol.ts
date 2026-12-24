/*
 * The protocol of every interaction session. A session is plain state plus the pure functions below:
 * values in, the next state and a list of effects out. It keeps no callback, reads no clock and
 * generates no id. Functions the application supplies (a validator, a drag modifier) arrive in the
 * options of each call and are never stored in the state.
 */
import type {
  ConnectionState,
  Edge,
  EdgeChange,
  InputSample,
  Node,
  NodeChange,
  Viewport,
  XYPosition,
} from '../../model/index.js';

/** `pending`: below its threshold. `ended` and `cancelled` are final. */
export type SessionStatus = 'pending' | 'active' | 'ended' | 'cancelled';

/** The least a session state holds. */
export type SessionState = Readonly<{ status: SessionStatus }>;

/** What the runtime knows at the moment of a step. */
export type SessionContext<Geometry, Options> = Readonly<{
  geometry: Geometry;
  options: Options;
  viewport: Readonly<Viewport>;
}>;

/** A step without input, for auto-pan and timeouts. */
export type SessionTick = Readonly<{
  time: number;
  /** How far the viewport moved, in screen pixels, since the last step. */
  viewportDelta: Readonly<XYPosition>;
}>;

/** Changes for the write path. Frames are live until the session ends. */
export type ChangesEffect<NodeType extends Node = Node, EdgeType extends Edge = Edge> = Readonly<{
  type: 'changes';
  nodeChanges: readonly NodeChange<NodeType>[];
  edgeChanges: readonly EdgeChange<EdgeType>[];
  live: boolean;
}>;

/**
 * The viewport to show, at once or as a transition. Without `interpolate` a transition uses the way of
 * the last programmatic one, as upstream does for a double click.
 */
export type ViewportEffect = Readonly<{
  type: 'viewport';
  viewport: Readonly<Viewport>;
  duration?: number;
  interpolate?: 'smooth' | 'linear';
}>;

/** Pan by this many screen pixels per frame and tick the session; `null` stops. */
export type AutoPanEffect = Readonly<{ type: 'autoPan'; velocity: Readonly<XYPosition> | null }>;

/** The connection state to publish. */
export type ConnectionEffect<NodeType extends Node = Node> = Readonly<{
  type: 'connection';
  state: ConnectionState<NodeType>;
}>;

/** Tick the session after this many milliseconds, unless another step happens first. */
export type WakeEffect = Readonly<{ type: 'wake'; delay: number }>;

/** The native event behind the sample must not have its default action. */
export type PreventDefaultEffect = Readonly<{ type: 'preventDefault' }>;

/** The description of an event an output can be fed from. */
export type EventEffect<Name extends string = string, Detail = unknown> = Readonly<{
  type: 'event';
  name: Name;
  detail: Detail;
  /** The input that caused it, `null` for a programmatic cause. An event a tick reports has the last input. */
  sample: InputSample | null;
}>;

/** Everything a step can ask of the runtime. */
export type SessionEffect<Event extends EventEffect = EventEffect> =
  ChangesEffect | ViewportEffect | AutoPanEffect | ConnectionEffect | WakeEffect | PreventDefaultEffect | Event;

/** The next state and what to do about it, in order. */
export type SessionStep<State extends SessionState, Effect extends SessionEffect = SessionEffect> = Readonly<{
  state: State;
  effects: readonly Effect[];
}>;

/** The step functions of one kind of session. */
export type SessionProtocol<
  Input,
  State extends SessionState,
  Geometry,
  Options,
  Effect extends SessionEffect = SessionEffect,
  Sample extends InputSample = InputSample,
> = Readonly<{
  /**
   * `null`: the session declines this input. Every other function takes the state the last step
   * returned, and the context as it is by then: a viewport the runtime was given by an effect comes
   * back as the same object, so a session can tell whether something else moved it.
   */
  start: (input: Input, context: SessionContext<Geometry, Options>) => SessionStep<State, Effect> | null;
  move: (state: State, sample: Sample, context: SessionContext<Geometry, Options>) => SessionStep<State, Effect>;
  end: (state: State, sample: Sample, context: SessionContext<Geometry, Options>) => SessionStep<State, Effect>;
  /**
   * Escape, a lost pointer or a destroyed flow. A gesture that yields its pointer to another one calls
   * `end` instead when what was done so far should stay.
   */
  cancel: (state: State, context: SessionContext<Geometry, Options>) => SessionStep<State, Effect>;
  tick: (state: State, tick: SessionTick, context: SessionContext<Geometry, Options>) => SessionStep<State, Effect>;
}>;
