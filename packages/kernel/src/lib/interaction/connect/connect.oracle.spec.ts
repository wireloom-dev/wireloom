/*
 * The rules of connecting against upstream. The check of the end handle and the move handler of
 * XYHandle.ts read the DOM, so the oracle does not have them: `upstreamMove` restates them, on the
 * upstream functions they call. Everything is compared in both connection modes, and exactly.
 */
import { arbitraries, differential, drag, geometry, handle as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import {
  ConnectionMode,
  type Connection,
  type HandleBounds,
  type HandleRef,
  type InternalNode,
  type NodeHandleBounds,
  type PointerSample,
  type Position,
  type XYPosition,
} from '../../model/index.js';
import { getClosestHandle, getNodeEntry, GridIndex } from '../../spatial/index.js';
import { centerOf, findHandle } from './find-handle.js';
import { connectSession, isConnectionValid, type ConnectHandle } from './index.js';

type Lookup = Parameters<typeof upstream.getHandle>[3];
type UpstreamNode = Lookup extends Map<string, infer Value> ? Value : never;

const options = { runs: 500 };
const asUpstream = (node: InternalNode): UpstreamNode => node as unknown as UpstreamNode;
const asLookup = (nodes: readonly InternalNode[]): Lookup => new Map(nodes.map((node) => [node.id, asUpstream(node)]));
const indexOf = (nodes: readonly InternalNode[]): GridIndex<InternalNode> => {
  const index = new GridIndex<InternalNode>();
  index.load(nodes.map(getNodeEntry));
  return index;
};

// A crowded layout: small nodes on a coarse grid, so that handles are near each other and equally far away.
const step = (from: number, to: number): fc.Arbitrary<number> => fc.integer({ min: from, max: to }).map((n) => n * 10);
const point = (from: number, to: number): fc.Arbitrary<XYPosition> =>
  fc.record({ x: step(from, to), y: step(from, to) });
const handleId = fc.constantFrom(null, 'h0', 'h1');
const type = fc.constantFrom('source' as const, 'target' as const);

function handles(nodeId: string): fc.Arbitrary<NodeHandleBounds> {
  const of = (handleType: 'source' | 'target'): fc.Arbitrary<HandleBounds[] | null> =>
    fc.option(
      fc.uniqueArray(
        fc
          .record({
            id: handleId,
            at: point(0, 4),
            position: arbitraries.sidePosition(),
            size: fc.constantFrom(0, 6, 10),
          })
          .map(({ id, at, position, size }): HandleBounds => ({
            id,
            nodeId,
            type: handleType,
            position,
            ...at,
            width: size,
            height: size,
          })),
        { selector: ({ id }) => id, maxLength: 3 },
      ),
      { freq: 8 },
    );
  return fc.record({ source: of('source'), target: of('target') });
}

const layout: fc.Arbitrary<InternalNode[]> = fc
  .tuple(
    ...['n0', 'n1', 'n2', 'n3'].map((id) =>
      fc.record({ handleBounds: handles(id), positionAbsolute: point(-5, 5) }).map((internals): InternalNode => {
        const node = { id, position: internals.positionAbsolute, data: {} };
        const measured = { width: 40, height: 40 };
        return { ...node, measured, internals: { ...internals, z: 0, userNode: node, isParent: false } };
      }),
    ),
  )
  .map((nodes) => nodes);

/** A handle of the layout, or now and then one that is not there. */
const refIn = (nodes: readonly InternalNode[]): fc.Arbitrary<HandleRef> => {
  const known = nodes.flatMap(({ id, internals: { handleBounds } }) =>
    [...(handleBounds?.source ?? []), ...(handleBounds?.target ?? [])].map((handle): HandleRef => ({
      nodeId: id,
      handleId: handle.id ?? null,
      type: handle.type,
    })),
  );
  const any = fc.record({ nodeId: fc.constantFrom('n0', 'n1', 'missing'), handleId, type });
  return known.length > 0 ? fc.oneof({ weight: 9, arbitrary: fc.constantFrom(...known) }, any) : any;
};

type Verdict = 'none' | 'yes' | 'no' | 'some';
/** A check of the application whose answer depends on what it is asked. */
const validatorOf = (verdict: Verdict): ((connection: Connection) => boolean) | undefined =>
  verdict === 'none'
    ? undefined
    : ({ source, target, sourceHandle }) =>
        verdict === 'some' ? source < target || sourceHandle === 'h0' : verdict === 'yes';
const verdict = fc.constantFrom<Verdict[]>('none', 'yes', 'no', 'some');

type Flags = Readonly<{ connectable: boolean; connectableEnd: boolean }>;
const often = fc.nat({ max: 5 }).map((n) => n > 0);
const flags: fc.Arbitrary<Flags> = fc.record({ connectable: often, connectableEnd: often });

const flagsByNode: fc.Arbitrary<Partial<Record<string, Flags>>> = fc.dictionary(
  fc.constantFrom('n0', 'n1', 'n2', 'n3'),
  flags,
  { noNullPrototype: true },
);

/** What `isValidHandle` of XYHandle.ts decides about the handle it has chosen. */
function upstreamIsValidHandle(from: HandleRef, to: HandleRef & Flags, mode: ConnectionMode, verdictNow: Verdict) {
  const isTarget = from.type === 'target';
  const connection: Connection = {
    source: isTarget ? to.nodeId : from.nodeId,
    sourceHandle: isTarget ? to.handleId : from.handleId,
    target: isTarget ? from.nodeId : to.nodeId,
    targetHandle: isTarget ? from.handleId : to.handleId,
  };
  const isConnectable = to.connectable && to.connectableEnd;
  const isValid =
    isConnectable &&
    (mode === ConnectionMode.Strict
      ? (isTarget && to.type === 'source') || (!isTarget && to.type === 'target')
      : to.nodeId !== from.nodeId || to.handleId !== from.handleId);
  return { connection, isValid: isValid && (validatorOf(verdictNow) ?? (() => true))(connection) };
}

const sampleAt = (container: XYPosition, handle?: HandleRef): PointerSample => ({
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  buttons: 1,
  client: container,
  container,
  flow: container,
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
  target: handle ? { handle } : {},
});

const opposite: Record<Position, Position> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

describe.each([ConnectionMode.Strict, ConnectionMode.Loose])('connecting in %s mode against upstream', (mode) => {
  const upstreamMode = mode === ConnectionMode.Strict ? upstream.ConnectionMode.Strict : upstream.ConnectionMode.Loose;

  differential(
    `connect.${mode}.isConnectionValid`,
    layout.chain((nodes) => fc.record({ from: refIn(nodes), to: refIn(nodes), flags, verdict })),
    (input) =>
      isConnectionValid(
        input.from,
        { ...input.to, ...input.flags },
        { connectionMode: mode, isValidConnection: validatorOf(input.verdict) },
      ),
    (input) => upstreamIsValidHandle(input.from, { ...input.to, ...input.flags }, mode, input.verdict).isValid,
    options,
  );

  differential(
    `connect.${mode}.findHandle`,
    layout.chain((nodes) => fc.record({ nodes: fc.constant(nodes), ref: refIn(nodes) })),
    ({ nodes, ref }) => {
      const node = nodes.find(({ id }) => id === ref.nodeId);
      const handle = node && findHandle(node, ref, mode);
      return handle ? { ...handle, ...centerOf(node, handle) } : null;
    },
    ({ nodes, ref }) => upstream.getHandle(ref.nodeId, ref.type, ref.handleId, asLookup(nodes), upstreamMode, true),
    options,
  );

  differential(
    `connect.${mode}.getClosestHandle`,
    layout.chain((nodes) =>
      fc.record({
        nodes: fc.constant(nodes),
        from: refIn(nodes),
        at: point(-7, 11),
        radius: fc.constantFrom(0, 10, 20, 50),
      }),
    ),
    ({ nodes, from, at, radius }) => getClosestHandle(indexOf(nodes), at, radius, { ...from, id: from.handleId }),
    ({ nodes, from, at, radius }) =>
      upstream.getClosestHandle(at, radius, asLookup(nodes), { ...from, id: from.handleId }),
    options,
  );

  // The whole of a move and of the end after it: which handle, whether it is valid, where the line ends.
  differential(
    `connect.${mode}.session`,
    layout.chain((nodes) =>
      fc.record({
        nodes: fc.constant(nodes),
        from: refIn(nodes),
        at: point(-20, 40),
        under: fc.option(refIn(nodes), { nil: undefined, freq: 2 }),
        viewport: fc.record({ x: step(-3, 3), y: step(-3, 3), zoom: fc.constantFrom(0.5, 1, 1.7, 3) }),
        radius: fc.constantFrom(10, 20, 50),
        flags: flagsByNode,
        verdict,
      }),
    ),
    (input) => {
      const { from, viewport, at, under } = input;
      const context = {
        geometry: {
          nodes: indexOf(input.nodes),
          handle: (handle: HandleRef): ConnectHandle => ({ ...handle, ...input.flags[handle.nodeId] }),
          size: { width: 300, height: 200 },
        },
        options: {
          connectionMode: mode,
          connectionRadius: input.radius,
          connectionDragThreshold: 0,
          autoPanOnConnect: true,
          autoPanSpeed: 15,
          isValidConnection: validatorOf(input.verdict),
        },
        viewport,
      };
      const started = connectSession.start({ kind: 'drag', handle: from, sample: sampleAt({ x: 0, y: 0 }) }, context);
      if (!started) return null;
      const moved = connectSession.move(started.state, sampleAt(at, under), context);
      const ended = connectSession.end(moved.state, sampleAt(at, under), context);
      const events = ended.effects.flatMap((effect) => (effect.type === 'event' ? [effect] : []));
      return {
        first: started.state.connection,
        connection: moved.state.connection,
        velocity: moved.state.drag?.autoPan ?? { x: 0, y: 0 },
        made: events.find(({ name }) => name === 'connect')?.detail ?? null,
        final: { inProgress: true, ...events.find(({ name }) => name === 'connectEnd')?.detail },
      };
    },
    (input) => {
      const { from, viewport, at, under } = input;
      const lookup = asLookup(input.nodes);
      const transform: [number, number, number] = [viewport.x, viewport.y, viewport.zoom];
      const node = lookup.get(from.nodeId);
      const measured = upstream.getHandle(from.nodeId, from.type, from.handleId, lookup, upstreamMode);
      if (!node || !measured) return null;
      const fromHandle = { ...measured, nodeId: from.nodeId, type: from.type };
      const first = {
        inProgress: true,
        isValid: null,
        from: upstream.getHandlePosition(node, fromHandle, undefined, true),
        fromHandle,
        fromPosition: fromHandle.position,
        fromNode: node,
        to: geometry.pointToRendererPoint({ x: 0, y: 0 }, transform),
        toHandle: null,
        toPosition: opposite[fromHandle.position],
        toNode: null,
        pointer: { x: 0, y: 0 },
      };
      const inFlow = geometry.pointToRendererPoint(at, transform);
      const closest = upstream.getClosestHandle(inFlow, input.radius, lookup, fromHandle);
      const checked =
        under ?? (closest && { nodeId: closest.nodeId, handleId: closest.id ?? null, type: closest.type });
      const result =
        checked &&
        upstreamIsValidHandle(
          from,
          { ...checked, connectable: true, connectableEnd: true, ...input.flags[checked.nodeId] },
          mode,
          input.verdict,
        );
      const toHandle =
        checked && upstream.getHandle(checked.nodeId, checked.type, checked.handleId, lookup, upstreamMode, true);
      const isValid = upstream.isConnectionValid(!!closest, !!result?.isValid);
      const to = toHandle && isValid ? geometry.rendererPointToPoint(toHandle, transform) : at;
      const connection = {
        ...first,
        isValid,
        to: geometry.pointToRendererPoint(to, transform),
        toHandle,
        toPosition: isValid && toHandle ? toHandle.position : opposite[fromHandle.position],
        toNode: toHandle ? lookup.get(toHandle.nodeId) : null,
        pointer: at,
      };
      const [x, y] = drag.calcAutoPan(at, { width: 300, height: 200 }, 15);
      return {
        first,
        connection,
        velocity: { x, y },
        made: result && isValid ? result.connection : null,
        final: { ...connection, toPosition: toHandle ? connection.toPosition : null },
      };
    },
    options,
  );
});
