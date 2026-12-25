import { describe, expect, it } from 'vitest';

import type { ConnectingEdge } from '../../graph/index.js';
import {
  ConnectionMode,
  initialConnection,
  type Connection,
  type HandleBounds,
  type HandleRef,
  type HandleType,
  type InternalNode,
  type PointerSample,
  type SampleTarget,
  type XYPosition,
} from '../../model/index.js';
import { getNodeEntry, GridIndex } from '../../spatial/index.js';
import type { SessionContext } from '../session/index.js';
import {
  connectSession,
  getHandleConnectionFlags,
  isConnectionValid,
  type ConnectEffect,
  type ConnectGeometry,
  type ConnectHandle,
  type ConnectionProgress,
  type ConnectInput,
  type ConnectOptions,
  type ConnectState,
} from './index.js';

type Context = SessionContext<ConnectGeometry, ConnectOptions>;
type Step = Readonly<{ state: ConnectState; effects: readonly ConnectEffect[] }>;

const ref = (nodeId: string, type: HandleType, handleId: string | null = null): HandleRef => ({
  nodeId,
  handleId,
  type,
});

/** A node of 100 by 40 with a target in the middle of its left side and a source in the middle of its right side. */
function nodeAt(id: string, x: number, y: number, ids: { source?: string; target?: string } = {}): InternalNode {
  const handle = (type: HandleType): HandleBounds => ({
    id: ids[type] ?? null,
    nodeId: id,
    type,
    position: type === 'source' ? 'right' : 'left',
    x: type === 'source' ? 95 : -5,
    y: 15,
    width: 10,
    height: 10,
  });
  const node = { id, position: { x, y }, data: {} };
  const handleBounds = { source: [handle('source')], target: [handle('target')] };
  return {
    ...node,
    measured: { width: 100, height: 40 },
    internals: { positionAbsolute: { x, y }, z: 0, userNode: node, isParent: false, handleBounds },
  };
}

// The source of `a` is at 100, 20 and the target of `b` at 300, 20.
const nodes = [nodeAt('a', 0, 0), nodeAt('b', 300, 0), nodeAt('c', 300, 200)];

function contextOf({
  geometry,
  options,
  viewport = { x: 0, y: 0, zoom: 1 },
  nodes: list = nodes,
}: {
  geometry?: Partial<ConnectGeometry>;
  options?: Partial<ConnectOptions>;
  viewport?: Context['viewport'];
  nodes?: readonly InternalNode[];
} = {}): Context {
  const index = new GridIndex<InternalNode>();
  index.load(list.map(getNodeEntry));
  return {
    geometry: { nodes: index, handle: (handle) => handle, size: { width: 1000, height: 1000 }, ...geometry },
    options: {
      connectionMode: ConnectionMode.Strict,
      connectionRadius: 20,
      connectionDragThreshold: 1,
      autoPanOnConnect: false,
      autoPanSpeed: 15,
      ...options,
    },
    viewport,
  };
}

const at = (x: number, y: number, target: SampleTarget = {}, more: Partial<PointerSample> = {}): PointerSample => ({
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  buttons: 1,
  // The pane is not at the corner of the browser viewport.
  client: { x: x + 7, y: y + 9 },
  container: { x, y },
  flow: { x, y },
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
  target,
  ...more,
});

function start(input: ConnectInput, context: Context): Step {
  const step = connectSession.start(input, context);
  if (!step) throw new Error('declined');
  return step;
}

const press = (handle: ConnectHandle, x: number, y: number): ConnectInput => ({
  kind: 'drag',
  handle,
  sample: at(x, y, { nodeId: handle.nodeId, handle }),
});

/** Presses a handle and moves through the samples. The last step is returned. */
function drag(input: ConnectInput, samples: readonly PointerSample[], context: Context): Step {
  return samples.reduce<Step>(
    (step, sample) => connectSession.move(step.state, sample, context),
    start(input, context),
  );
}

const fromA = press(ref('a', 'source'), 100, 20);
const eventsOf = (effects: readonly ConnectEffect[]): [string, unknown][] =>
  effects.flatMap((effect) => (effect.type === 'event' ? [[effect.name, effect.detail]] : []));
const namesOf = (effects: readonly ConnectEffect[]): string[] =>
  effects.map((effect) => (effect.type === 'event' ? effect.name : effect.type));
const aToB: Connection = { source: 'a', sourceHandle: null, target: 'b', targetHandle: null };

describe('isConnectionValid', () => {
  const source = ref('a', 'source', 's');
  const otherSource = ref('b', 'source', 's');
  const otherTarget = ref('b', 'target', 't');
  const refuse = (): boolean => false;

  it.each<[string, HandleRef, ConnectHandle, ((connection: Connection) => boolean) | undefined, boolean, boolean]>([
    ['source to target', source, otherTarget, undefined, true, true],
    ['target to source', otherTarget, source, undefined, true, true],
    ['source to source', source, otherSource, undefined, false, true],
    ['target to target', otherTarget, ref('a', 'target', 't'), undefined, false, true],
    ['the same node, another handle', source, ref('a', 'target', 't'), undefined, true, true],
    ['the same node, the other type with the same id', source, ref('a', 'target', 's'), undefined, true, false],
    ['the same handle', source, source, undefined, false, false],
    ['not connectable', source, { ...otherTarget, connectable: false }, undefined, false, false],
    [
      'a start that is not connectable',
      { ...source, connectable: false } as HandleRef,
      otherTarget,
      undefined,
      false,
      false,
    ],
    ['not connectable as end', source, { ...otherTarget, connectableEnd: false }, undefined, false, false],
    ['not connectable as start', source, { ...otherTarget, connectableStart: false }, undefined, true, true],
    ['the validator accepts', source, otherTarget, () => true, true, true],
    ['the validator refuses', source, otherTarget, refuse, false, false],
  ])('%s', (_, from, to, isValidConnection, strict, loose) => {
    expect(isConnectionValid(from, to, { connectionMode: ConnectionMode.Strict, isValidConnection })).toBe(strict);
    expect(isConnectionValid(from, to, { connectionMode: ConnectionMode.Loose, isValidConnection })).toBe(loose);
  });

  it('asks the validator last, about the connection in its final direction', () => {
    const asked: Connection[] = [];
    const isValidConnection = (connection: Connection): boolean => asked.push(connection) > 0;
    const options = { connectionMode: ConnectionMode.Strict, isValidConnection };
    isConnectionValid(source, otherSource, options);
    isConnectionValid(source, { ...otherTarget, connectable: false }, options);
    expect(asked).toEqual([]);
    isConnectionValid(source, otherTarget, options);
    isConnectionValid(otherTarget, source, options);
    const connection = { source: 'a', sourceHandle: 's', target: 'b', targetHandle: 't' };
    expect(asked).toEqual([connection, connection]);
  });
});

describe('starting', () => {
  it('begins once the pointer is further than the threshold from the press', () => {
    const context = contextOf({ options: { connectionDragThreshold: 5 } });
    const pressed = start(fromA, context);
    expect(pressed).toMatchObject({ state: { status: 'pending', connection: initialConnection }, effects: [] });

    const near = connectSession.move(pressed.state, at(103, 24), context);
    expect(near).toEqual({ state: pressed.state, effects: [] });

    const far = connectSession.move(near.state, at(104, 24), context);
    expect(far.state.status).toBe('active');
    // The start is told with the connection as it was at the press, and with the press itself.
    expect(namesOf(far.effects)).toEqual(['connection', 'connectStart', 'connection']);
    expect(far.effects[0]).toMatchObject({ state: { from: { x: 100, y: 20 }, to: { x: 100, y: 20 } } });
    expect(far.effects[1]).toMatchObject({
      detail: { nodeId: 'a', handleId: null, handleType: 'source' },
      sample: fromA.sample,
    });
  });

  it('begins where the pointer was pressed on the screen, also when the viewport moved since', () => {
    const { state } = start(fromA, contextOf());
    const { effects } = connectSession.move(state, at(150, 60), contextOf({ viewport: { x: 10, y: 0, zoom: 1 } }));
    expect(effects[0]).toMatchObject({ state: { from: { x: 100, y: 20 }, to: { x: 90, y: 20 } } });
  });

  it('begins with the press when the threshold is 0', () => {
    const started = start(fromA, contextOf({ options: { connectionDragThreshold: 0 } }));
    expect(started.state.status).toBe('active');
    expect(namesOf(started.effects)).toEqual(['connection', 'connectStart']);
  });

  it.each<[string, ConnectInput]>([
    ['another button', { ...fromA, sample: at(100, 20, {}, { button: 2 }) }],
    ['a handle that is not connectable', press({ ...ref('a', 'source'), connectable: false }, 100, 20)],
    ['a handle where no connection starts', press({ ...ref('a', 'source'), connectableStart: false }, 100, 20)],
    ['an unknown node', press(ref('missing', 'source'), 100, 20)],
    ['a handle that is not measured', press(ref('a', 'source', 'missing'), 100, 20)],
  ])('declines %s', (_, input) => {
    expect(connectSession.start(input, contextOf())).toBeNull();
  });

  it('takes the side from the descriptor when it has one', () => {
    const { state } = drag(press({ ...ref('a', 'source'), position: 'bottom' }, 100, 20), [at(150, 90)], contextOf());
    expect(state.connection).toMatchObject({ fromPosition: 'bottom', toPosition: 'top' });
  });
});

describe('following the pointer', () => {
  it('has the upstream shape away from every handle', () => {
    const { state, effects } = drag(fromA, [at(200, 100)], contextOf());
    expect(state.connection).toEqual({
      inProgress: true,
      isValid: null,
      from: { x: 100, y: 20 },
      fromHandle: nodes[0]?.internals.handleBounds?.source?.[0],
      fromPosition: 'right',
      fromNode: nodes[0],
      to: { x: 200, y: 100 },
      toHandle: null,
      toPosition: 'left',
      toNode: null,
      pointer: { x: 200, y: 100 },
    });
    expect(effects.at(-1)).toEqual({ type: 'connection', state: state.connection });
  });

  it('works in flow coordinates, with the pointer relative to the pane', () => {
    const context = contextOf({ viewport: { x: 50, y: -10, zoom: 2 } });
    expect(drag(fromA, [at(450, 190)], context).state.connection).toMatchObject({
      to: { x: 200, y: 100 },
      pointer: { x: 450, y: 190 },
    });
    // The target of b is at 300, 20 in the flow, so at 650, 30 on the pane.
    expect(drag(fromA, [at(660, 40)], context).state.connection).toMatchObject({
      isValid: true,
      to: { x: 300, y: 20 },
      pointer: { x: 660, y: 40 },
    });
  });

  it('sits on an accepted handle within the radius', () => {
    const { connection } = drag(fromA, [at(290, 30)], contextOf()).state;
    expect(connection).toMatchObject({
      isValid: true,
      to: { x: 300, y: 20 },
      toHandle: { nodeId: 'b', type: 'target', x: 300, y: 20 },
      toPosition: 'left',
      pointer: { x: 290, y: 30 },
    });
    expect(connection.toNode).toBe(nodes[1]);
  });

  it('stays at the pointer when the handle within the radius is refused', () => {
    expect(drag(fromA, [at(390, 30)], contextOf()).state.connection).toMatchObject({
      isValid: false,
      to: { x: 390, y: 30 },
      toHandle: { nodeId: 'b', type: 'source' },
      toPosition: 'left',
    });
  });

  it('prefers the handle under the pointer to a closer one', () => {
    const { connection } = drag(fromA, [at(300, 21, { handle: ref('c', 'target') })], contextOf()).state;
    expect(connection).toMatchObject({ isValid: true, to: { x: 300, y: 220 }, toHandle: { nodeId: 'c' } });
  });

  it('is not invalid above a refused handle whose centre is out of reach, as upstream', () => {
    const { connection } = drag(fromA, [at(200, 100, { handle: ref('c', 'source') })], contextOf()).state;
    expect(connection).toMatchObject({ isValid: null, toHandle: { nodeId: 'c' }, to: { x: 200, y: 100 } });
  });

  it('refuses a handle that is not rendered', () => {
    const context = contextOf({ geometry: { handle: () => undefined } });
    expect(drag(fromA, [at(300, 20)], context).state.connection).toMatchObject({
      isValid: false,
      toHandle: null,
      toNode: null,
      to: { x: 300, y: 20 },
    });
  });

  it('connects to a handle that is rendered but not measured, without sitting on it', () => {
    const context = contextOf();
    const { state } = drag(fromA, [at(200, 100, { handle: ref('b', 'target', 'new') })], context);
    expect(state.connection).toMatchObject({ isValid: true, toHandle: null, to: { x: 200, y: 100 } });
    const { effects } = connectSession.end(state, at(200, 100), context);
    expect(eventsOf(effects)[0]).toEqual(['connect', { ...aToB, targetHandle: 'new' }]);
  });

  it('finds a handle that was declared without a name', () => {
    const declared = nodeAt('b', 300, 0);
    const target = (declared.internals.handleBounds?.target ?? []).map((handle) => ({ ...handle }));
    for (const handle of target) delete handle.id;
    const handleBounds = { source: null, target };
    const b = { ...declared, internals: { ...declared.internals, handleBounds } };
    const context = contextOf({ nodes: [nodeAt('a', 0, 0), b] });
    const { state } = drag(fromA, [at(300, 20)], context);
    expect(eventsOf(connectSession.end(state, at(300, 20), context).effects)[0]).toEqual(['connect', aToB]);
  });

  it('starts where the start handle is now, and stays there when its node is gone', () => {
    const { state } = drag(fromA, [at(200, 100)], contextOf());
    const moved = connectSession.move(state, at(200, 101), contextOf({ nodes: [nodeAt('a', 10, 10)] }));
    expect(moved.state.connection.from).toEqual({ x: 110, y: 30 });
    const gone = connectSession.move(moved.state, at(200, 102), contextOf({ nodes: [] }));
    expect(gone.state.connection.from).toEqual({ x: 110, y: 30 });
  });

  it('gives the same steps for the same inputs, as plain data, and changes no input', () => {
    const context = contextOf();
    const samples = [at(200, 100), at(290, 30), at(980, 30)];
    const before = structuredClone([fromA, samples]);
    const first = drag(fromA, samples, context);
    expect(drag(fromA, samples, context)).toEqual(first);
    expect(structuredClone(first)).toEqual(first);
    expect([fromA, samples]).toEqual(before);
  });
});

describe('ending', () => {
  const context = contextOf();
  const over = { connection: initialConnection, clickStart: null, drag: null };

  it('gives a connection and the final state at an accepted handle', () => {
    const { state } = drag(fromA, [at(290, 30)], context);
    const ended = connectSession.end(state, at(290, 30), context);
    expect(ended.state).toMatchObject({ status: 'ended', ...over });
    expect(namesOf(ended.effects)).toEqual(['connect', 'connectEnd', 'connection']);
    const [connect, end] = eventsOf(ended.effects);
    expect(connect).toEqual(['connect', aToB]);
    expect(end?.[1]).toMatchObject({ isValid: true, to: { x: 300, y: 20 }, toPosition: 'left' });
    expect(end?.[1]).not.toHaveProperty('inProgress');
    expect(ended.effects.at(-1)).toEqual({ type: 'connection', state: initialConnection });
  });

  it.each<[string, PointerSample, object]>([
    ['away from every handle', at(200, 100), { isValid: null, toHandle: null, toPosition: null }],
    ['at a refused handle', at(390, 30), { isValid: false, toHandle: { nodeId: 'b' }, toPosition: 'left' }],
  ])('gives no connection %s, but the final state', (_, sample, connectionState) => {
    const { effects } = connectSession.end(drag(fromA, [sample], context).state, sample, context);
    expect(eventsOf(effects)).toMatchObject([['connectEnd', connectionState]]);
  });

  it('gives the same connection from the other end', () => {
    const { state } = drag(press(ref('b', 'target'), 300, 20), [at(110, 25)], context);
    expect(eventsOf(connectSession.end(state, at(110, 25), context).effects)[0]).toEqual(['connect', aToB]);
  });

  it('is only a press when the threshold was not passed', () => {
    const { state } = start(fromA, context);
    expect(connectSession.end(state, at(100, 20), context)).toMatchObject({
      state: { status: 'ended', ...over },
      effects: [],
    });
    expect(connectSession.cancel(state, context)).toMatchObject({
      state: { status: 'cancelled', ...over },
      effects: [],
    });
  });

  it('gives no connection when it is cancelled, but the final state', () => {
    const cancelled = connectSession.cancel(drag(fromA, [at(290, 30)], context).state, context);
    expect(cancelled.state).toMatchObject({ status: 'cancelled', ...over });
    expect(namesOf(cancelled.effects)).toEqual(['connectEnd', 'connection']);
    expect(cancelled.effects[0]).toMatchObject({ sample: null });
  });

  it('is over for good', () => {
    const { state } = connectSession.cancel(drag(fromA, [at(290, 30)], context).state, context);
    const none = { state, effects: [] };
    expect(connectSession.move(state, at(1, 1), context)).toEqual(none);
    expect(connectSession.end(state, at(1, 1), context)).toEqual(none);
    expect(connectSession.cancel(state, context)).toEqual(none);
    expect(connectSession.tick(state, { time: 0, viewportDelta: { x: 1, y: 1 } }, context)).toEqual(none);
  });

  it('does not listen to another pointer', () => {
    const { state } = drag(fromA, [at(290, 30)], context);
    const second = at(500, 500, {}, { pointerId: 2, pointerType: 'touch' });
    expect(connectSession.move(state, second, context)).toEqual({ state, effects: [] });
    expect(connectSession.end(state, second, context)).toEqual({ state, effects: [] });
    expect(eventsOf(connectSession.end(state, at(290, 30), context).effects)[0]).toEqual(['connect', aToB]);
  });
});

describe('two clicks', () => {
  const context = contextOf();
  const click = (handle: ConnectHandle, where: XYPosition = { x: 0, y: 0 }): ConnectInput => ({
    kind: 'click',
    handle,
    sample: at(where.x, where.y, { nodeId: handle.nodeId, handle }),
  });
  const nothing = {
    isValid: null,
    from: null,
    fromHandle: null,
    fromPosition: null,
    fromNode: null,
    to: null,
    toHandle: null,
    toPosition: null,
    toNode: null,
    pointer: null,
  };
  const pending = start(click(ref('a', 'source')), context);

  it('waits for the second click', () => {
    expect(pending.state).toMatchObject({ status: 'pending', clickStart: ref('a', 'source') });
    expect(eventsOf(pending.effects)).toEqual([
      ['clickConnectStart', { nodeId: 'a', handleId: null, handleType: 'source' }],
    ]);
    expect(connectSession.start(click({ ...ref('a', 'source'), connectableStart: false }), context)).toBeNull();
  });

  it.each<[string, HandleRef, HandleRef, Partial<Context['options']>, Connection | null]>([
    ['another handle', ref('a', 'source'), ref('b', 'target'), {}, aToB],
    ['another handle, from the other end', ref('b', 'target'), ref('a', 'source'), {}, aToB],
    ['a source again', ref('a', 'source'), ref('b', 'source'), {}, null],
    ['a source again, in loose mode', ref('a', 'source'), ref('b', 'source'), { connectionMode: 'loose' }, aToB],
    ['the same handle', ref('a', 'source'), ref('a', 'source'), {}, null],
    [
      'a handle the application refuses',
      ref('a', 'source'),
      ref('b', 'target'),
      { isValidConnection: () => false },
      null,
    ],
  ])('ends at %s, by the rules of a drag', (_, first, second, options, connection) => {
    const clicks = contextOf({ options });
    const { state } = start(click(first), clicks);
    const ended = connectSession.end(state, at(9, 9, { nodeId: second.nodeId, handle: second }), clicks);
    expect(ended.state.status).toBe('ended');
    expect(eventsOf(ended.effects)).toEqual([
      ...(connection ? [['connect', connection]] : []),
      ['clickConnectEnd', nothing],
    ]);
    const sample = at(second.nodeId === 'a' ? 100 : second.type === 'target' ? 300 : 400, 20, { handle: second });
    const dragged = drag(press(first, 0, 0), [sample], clicks);
    const madeBy = (effects: readonly ConnectEffect[]) => eventsOf(effects).filter(([name]) => name === 'connect');
    expect(madeBy(connectSession.end(dragged.state, sample, clicks).effects)).toEqual(madeBy(ended.effects));
  });

  it('ends without a connection at a handle that is not known', () => {
    const unknown = contextOf({ geometry: { handle: () => undefined } });
    const { effects } = connectSession.end(pending.state, at(9, 9, { handle: ref('b', 'target') }), unknown);
    expect(eventsOf(effects)).toEqual([['clickConnectEnd', nothing]]);
  });

  it('is cancelled by a click on the pane, and by a command', () => {
    const onPane = connectSession.end(pending.state, at(500, 500), context);
    expect(onPane.state).toMatchObject({ status: 'cancelled', clickStart: null });
    expect(eventsOf(onPane.effects)).toEqual([['clickConnectEnd', nothing]]);
    const byCommand = connectSession.cancel(pending.state, context);
    expect(byCommand.state).toEqual(onPane.state);
    expect(byCommand.effects).toEqual([{ ...onPane.effects[0], sample: null }]);
  });

  it('goes on after panning, a dragged selection and a click on a node or an edge', () => {
    const panned = contextOf({ viewport: { x: 80, y: 80, zoom: 1 } });
    const steps = [
      connectSession.move(pending.state, at(20, 20), context),
      connectSession.move(pending.state, at(100, 100), context),
      connectSession.tick(pending.state, { time: 0, viewportDelta: { x: 80, y: 80 } }, panned),
      connectSession.end(pending.state, at(350, 20, { nodeId: 'b' }), panned),
      connectSession.end(pending.state, at(200, 20, { edgeId: 'e' }), panned),
    ];
    for (const step of steps) expect(step).toEqual({ state: pending.state, effects: [] });
  });
});

describe('reconnecting', () => {
  const context = contextOf();
  const edge: ConnectingEdge = { id: 'e', source: 'a', target: 'b' };
  const reconnect = (fixedEnd: HandleType, moved: ConnectingEdge = edge): ConnectInput => ({
    kind: 'reconnect',
    edge: moved,
    fixedEnd,
    sample: at(290, 20, { edgeId: 'e' }),
  });

  it('moves the target end and keeps the source', () => {
    const moved = drag(reconnect('source'), [at(290, 215)], context);
    expect(eventsOf(moved.effects)).toEqual([
      ['reconnectStart', { edgeId: 'e', handleType: 'source' }],
      ['connectStart', { nodeId: 'a', handleId: null, handleType: 'source' }],
    ]);
    expect(moved.state.connection).toMatchObject({ isValid: true, from: { x: 100, y: 20 }, to: { x: 300, y: 220 } });

    const { effects } = connectSession.end(moved.state, at(290, 215), context);
    expect(namesOf(effects)).toEqual(['reconnect', 'connectEnd', 'reconnectEnd', 'connection']);
    const [made, end, reconnectEnd] = eventsOf(effects);
    expect(made?.[1]).toEqual({ edgeId: 'e', connection: { ...aToB, target: 'c' } });
    expect(reconnectEnd?.[1]).toEqual({ edgeId: 'e', handleType: 'source', connectionState: end?.[1] });
  });

  it('moves the source end and keeps the target', () => {
    const { state } = drag(reconnect('target'), [at(395, 215)], context);
    const { effects } = connectSession.end(state, at(395, 215), context);
    expect(eventsOf(effects)[0]).toEqual(['reconnect', { edgeId: 'e', connection: { ...aToB, source: 'c' } }]);
  });

  it('names the handles of the edge', () => {
    const list = [nodeAt('a', 0, 0, { source: 'out' }), nodeAt('b', 300, 0, { target: 'in' }), nodeAt('c', 300, 200)];
    const named = contextOf({ nodes: list });
    const moved = { ...edge, sourceHandle: 'out', targetHandle: 'in' };
    const resultOf = (fixedEnd: HandleType, sample: PointerSample): unknown => {
      const { state } = drag(reconnect(fixedEnd, moved), [sample], named);
      return state.drag?.result;
    };
    expect(resultOf('source', at(300, 220))).toEqual({ ...aToB, sourceHandle: 'out', target: 'c' });
    expect(resultOf('target', at(400, 220))).toEqual({ ...aToB, source: 'c', targetHandle: 'in' });
  });

  it('ends with nothing on the pane, and asks for auto-pan like a new connection', () => {
    const panning = contextOf({ options: { autoPanOnConnect: true } });
    const { state, effects } = drag(reconnect('source'), [at(995, 500)], panning);
    expect(effects.at(-1)).toMatchObject({ type: 'autoPan', velocity: { x: expect.any(Number) as number, y: 0 } });
    expect(namesOf(connectSession.end(state, at(995, 500), panning).effects)).toEqual([
      'connectEnd',
      'reconnectEnd',
      'connection',
      'autoPan',
    ]);
  });
});

describe('auto-pan', () => {
  const panningAt = (viewport: Context['viewport']): Context =>
    contextOf({ options: { autoPanOnConnect: true }, viewport });
  const context = panningAt({ x: 0, y: 0, zoom: 1 });
  const velocitiesOf = ({ effects }: Step): unknown[] =>
    effects.flatMap((effect) => (effect.type === 'autoPan' ? [effect.velocity] : []));

  it('is asked for near the edge of the pane, once per velocity, and stopped further in', () => {
    const near = drag(fromA, [at(1000, 500)], context);
    expect(velocitiesOf(near)).toEqual([{ x: -15, y: 0 }]);
    const along = connectSession.move(near.state, at(1000, 510), context);
    expect(velocitiesOf(along)).toEqual([]);
    const inside = connectSession.move(along.state, at(500, 500), context);
    expect(velocitiesOf(inside)).toEqual([null]);
    expect(velocitiesOf(connectSession.move(inside.state, at(501, 500), context))).toEqual([]);
  });

  it('stops when the connection ends or is cancelled', () => {
    const { state } = drag(fromA, [at(1000, 500)], context);
    expect(velocitiesOf(connectSession.end(state, at(1000, 500), context))).toEqual([null]);
    expect(velocitiesOf(connectSession.cancel(state, context))).toEqual([null]);
  });

  it('is not asked for when the option is off', () => {
    const { state } = drag(fromA, [at(1000, 500)], context);
    const off = contextOf();
    expect(velocitiesOf(drag(fromA, [at(1000, 500)], off))).toEqual([]);
    expect(velocitiesOf(connectSession.tick(state, { time: 0, viewportDelta: { x: 0, y: 0 } }, off))).toEqual([null]);
  });

  it('keeps the end under the pointer on every tick, by the viewport as it is then', () => {
    const { state } = drag(fromA, [at(1000, 500)], panningAt({ x: 0, y: 0, zoom: 2 }));
    expect(state.connection.to).toEqual({ x: 500, y: 250 });
    const panned = panningAt({ x: -15, y: 0, zoom: 2 });
    const ticked = connectSession.tick(state, { time: 16, viewportDelta: { x: -15, y: 0 } }, panned);
    expect(ticked.effects).toEqual([{ type: 'connection', state: ticked.state.connection }]);
    expect(ticked.state.connection).toMatchObject({ to: { x: 507.5, y: 250 }, pointer: { x: 1000, y: 500 } });
    // At the end of the translate extent the viewport does not move any more.
    const stopped = connectSession.tick(ticked.state, { time: 32, viewportDelta: { x: 0, y: 0 } }, panned);
    expect(stopped.effects).toEqual([]);
    // The end event has the last position too, also when no tick came in between.
    const { effects } = connectSession.end(state, at(1000, 500), panned);
    expect(eventsOf(effects)).toMatchObject([['connectEnd', { to: { x: 507.5, y: 250 } }]]);
  });
});

describe('getHandleConnectionFlags', () => {
  const idle: ConnectionProgress = { connection: initialConnection, clickStart: null, connectionMode: 'strict' };
  const loose = contextOf({ options: { connectionMode: ConnectionMode.Loose } });
  const strict = contextOf();
  const atTarget = drag(fromA, [at(300, 20)], strict).state;
  const atSource = drag(fromA, [at(400, 20)], strict).state;
  const looseAtPane = drag(fromA, [at(200, 100)], loose).state;
  const clicked = start({ kind: 'click', handle: ref('a', 'source'), sample: at(100, 20) }, strict).state;

  /** The classes upstream writes, in the order of its class list. */
  const classesOf = (progress: ConnectionProgress, handle: ConnectHandle): string[] => {
    const flags = getHandleConnectionFlags(progress, handle);
    const names = {
      clickconnecting: flags.clickConnecting,
      connectingfrom: flags.connectingFrom,
      connectingto: flags.connectingTo,
      valid: flags.valid,
      connectionindicator: flags.connectionIndicator,
    };
    return Object.entries(names).flatMap(([name, isOn]) => (isOn ? [name] : []));
  };

  // The expected classes follow from the class list of upstream's Handle, after a first click from the one of 13.1.0.
  it.each<[string, ConnectionProgress, ConnectHandle, string[]]>([
    ['idle', idle, ref('a', 'source'), ['connectionindicator']],
    ['idle, not connectable', idle, { ...ref('a', 'source'), connectable: false }, []],
    ['idle, no start', idle, { ...ref('a', 'source'), connectableStart: false }, []],
    ['idle, no end', idle, { ...ref('a', 'source'), connectableEnd: false }, ['connectionindicator']],
    ['the start of a drag', atTarget, ref('a', 'source'), ['connectingfrom']],
    ['an accepted end', atTarget, ref('b', 'target'), ['connectingto', 'valid', 'connectionindicator']],
    ['a refused end', atSource, ref('b', 'source'), ['connectingto']],
    ['a possible end', atTarget, ref('c', 'target'), ['connectionindicator']],
    ['a possible end, no end', atTarget, { ...ref('c', 'target'), connectableEnd: false }, []],
    ['a possible end, no start', atTarget, { ...ref('c', 'target'), connectableStart: false }, ['connectionindicator']],
    ['the same type', atTarget, ref('c', 'source'), []],
    ['the same type, loose', looseAtPane, ref('c', 'source'), ['connectionindicator']],
    ['the start, loose', looseAtPane, ref('a', 'source'), ['connectingfrom']],
    ['another id on the node of the start, loose', looseAtPane, ref('a', 'source', 'x'), ['connectionindicator']],
    ['the first click', clicked, ref('a', 'source'), ['clickconnecting', 'connectionindicator']],
    [
      'the first click, no end',
      clicked,
      { ...ref('a', 'source'), connectableEnd: false },
      ['clickconnecting', 'connectionindicator'],
    ],
    ['the other type beside the first click', clicked, ref('a', 'target'), ['connectionindicator']],
    ['another id beside the first click', clicked, ref('a', 'source', 'x'), ['connectionindicator']],
    ['another handle after the first click', clicked, ref('b', 'target'), ['connectionindicator']],
    [
      'no start after the first click',
      clicked,
      { ...ref('b', 'target'), connectableStart: false },
      ['connectionindicator'],
    ],
    ['no end after the first click', clicked, { ...ref('b', 'target'), connectableEnd: false }, []],
  ])('%s', (_, progress, handle, classes) => {
    expect(classesOf(progress, handle)).toEqual(classes);
  });

  it('treats a declared handle without a name as one without an id', () => {
    const { connection } = atTarget;
    if (!connection.inProgress) throw new Error('not connecting');
    const fromHandle = { ...connection.fromHandle };
    delete fromHandle.id;
    const progress: ConnectionProgress = { ...idle, connection: { ...connection, fromHandle } };
    expect(classesOf(progress, ref('a', 'source'))).toEqual(['connectingfrom']);
    expect(classesOf({ ...progress, connectionMode: 'loose' }, ref('a', 'source'))).toEqual(['connectingfrom']);
  });
});
