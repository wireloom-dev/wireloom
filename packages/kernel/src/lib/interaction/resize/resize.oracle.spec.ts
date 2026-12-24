/*
 * The rules of resizing against upstream. XYResizer.ts needs an element and d3-drag, so the oracle does
 * not have it: `upstreamFrames` restates its handlers and what NodeResizeControl.tsx does with their
 * result, on the upstream functions they call. The differences are those of the proposed decision
 * WP-029-resize-differences.
 */
import { differential, geometry, graph, resizer } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import { applyNodeChanges } from '../../changes/index.js';
import type {
  ControlPosition,
  CoordinateExtent,
  InternalNode,
  Node,
  NodeChange,
  NodeOrigin,
  PointerSample,
  Rect,
  ResizeParamsWithDirection,
  XYPosition,
} from '../../model/index.js';
import { getControlDirection, getDimensionsAfterResize, getResizeDirection } from './dimensions.js';
import { resizeSession, type ResizeEffect, type ResizeOptions } from './index.js';

const controls: readonly ControlPosition[] = [
  'top',
  'right',
  'bottom',
  'left',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
];
const control = fc.constantFrom(...controls);
const origin = fc.constantFrom<NodeOrigin[]>([0, 0], [0.5, 0.5], [1, 1], [0, 1], [0.25, 0.75]);
const point = (from: number, to: number): fc.Arbitrary<XYPosition> =>
  fc.record({ x: fc.integer({ min: from, max: to }), y: fc.integer({ min: from, max: to }) });
const length = (from: number, to: number): fc.Arbitrary<number> => fc.integer({ min: from, max: to });
const limits = fc.record({
  minWidth: fc.constantFrom(0, 10, 60),
  minHeight: fc.constantFrom(0, 10, 40),
  maxWidth: fc.constantFrom(Number.MAX_VALUE, 130),
  maxHeight: fc.constantFrom(Number.MAX_VALUE, 90),
});

describe('the arithmetic of a resize against upstream', () => {
  differential(
    'resize.getControlDirection',
    control,
    (position) => getControlDirection(position),
    (position) => resizer.getControlDirection(position),
    { examples: controls },
  );

  differential(
    'resize.getResizeDirection',
    fc.record({
      size: fc.record({ width: length(0, 3), height: length(0, 3) }),
      previous: fc.record({ width: length(0, 3), height: length(0, 3) }),
      control,
    }),
    ({ size, previous, control: position }) => getResizeDirection(size, previous, getControlDirection(position)),
    ({ size, previous, control: position }) =>
      resizer.getResizeDirection({
        ...size,
        prevWidth: previous.width,
        prevHeight: previous.height,
        ...resizer.getControlDirection(position),
      }),
    { runs: 1000 },
  );

  // An extent around the start, and children inside it, as a session makes them.
  const around = (from: number, to: number): fc.Arbitrary<CoordinateExtent> =>
    fc
      .tuple(length(from, to), length(from, to), length(from, to), length(from, to))
      .map(([left, top, right, bottom]) => [
        [-left, -top],
        [100 + right, 60 + bottom],
      ]);

  for (const keepAspectRatio of [false, true]) {
    for (const [name, extent, childExtent] of [
      ['free', fc.constant(undefined), fc.constant(undefined)],
      ['extent', around(0, 50), fc.constant(undefined)],
      ['childExtent', fc.constant(undefined), around(-30, 0)],
      ['both', around(0, 50), around(-30, 0)],
    ] as const) {
      for (const position of controls) {
        differential(
          `resize.getDimensionsAfterResize.${name}.${keepAspectRatio ? 'ratio.' : ''}${position}`,
          fc.record({
            at: point(-20, 20),
            pointer: fc.record({
              x: fc.double({ min: -150, max: 150, noNaN: true }),
              y: fc.double({ min: -150, max: 150, noNaN: true }),
            }),
            limits,
            nodeOrigin: origin,
            extent,
            childExtent,
          }),
          (input) =>
            getDimensionsAfterResize({
              start: { ...input.at, width: 100, height: 60, pointerX: 3, pointerY: 4, aspectRatio: 100 / 60 },
              direction: getControlDirection(position),
              pointer: input.pointer,
              limits: input.limits,
              keepAspectRatio,
              nodeOrigin: input.nodeOrigin,
              extent: input.extent,
              childExtent: input.childExtent,
            }),
          (input) =>
            resizer.getDimensionsAfterResize(
              { ...input.at, width: 100, height: 60, pointerX: 3, pointerY: 4, aspectRatio: 100 / 60 },
              resizer.getControlDirection(position),
              { ...input.pointer, xSnapped: input.pointer.x, ySnapped: input.pointer.y },
              input.limits,
              keepAspectRatio,
              input.nodeOrigin,
              input.extent,
              input.childExtent,
            ),
          { runs: 300 },
        );
      }
    }
  }
});

type UpstreamNodes = Parameters<typeof graph.adoptUserNodes>[0];
type Lookup = Parameters<typeof graph.adoptUserNodes>[1];
type ParentLookup = Parameters<typeof graph.adoptUserNodes>[2];

/** The internal nodes of upstream, which both sides read. */
function adopt(nodes: readonly Node[], nodeOrigin: NodeOrigin): { lookup: Lookup; parents: ParentLookup } {
  const lookup: Lookup = new Map();
  const parents: ParentLookup = new Map();
  // The two packages declare the same shapes; upstream's name its enum types.
  graph.adoptUserNodes(nodes as readonly unknown[] as UpstreamNodes, lookup, parents, { nodeOrigin });
  graph.updateAbsolutePositions(lookup, parents, { nodeOrigin });
  return { lookup, parents };
}

type Input = Readonly<{
  nodes: Node[];
  control: ControlPosition;
  nodeOrigin: NodeOrigin;
  viewport: { x: number; y: number; zoom: number };
  press: XYPosition;
  moves: XYPosition[];
  limits: { minWidth: number; minHeight: number; maxWidth: number; maxHeight: number };
  keepAspectRatio: boolean;
  resizeDirection: 'horizontal' | 'vertical' | null;
  snapToGrid: boolean;
  veto: boolean;
}>;

const snapGrid: [number, number] = [15, 10];
/** A veto whose answer depends on what it is asked. */
const allows = ({ width, height, direction }: ResizeParamsWithDirection): boolean =>
  Math.round(width + height) % 3 !== 0 || direction[0] === direction[1];

/** What one step gives: what was reported, and every node after it. */
type Frame = Readonly<{ event: unknown; nodes: readonly Node[] }>;
type Frames = Readonly<{
  start: Rect;
  frames: Frame[];
  end: unknown;
  nodes: readonly Node[];
}>;

function kernelFrames(input: Input): Frames {
  let { nodes } = input;
  const resizeOptions: ResizeOptions = {
    ...input.limits,
    keepAspectRatio: input.keepAspectRatio,
    resizeDirection: input.resizeDirection ?? undefined,
    shouldResize: input.veto ? allows : undefined,
    snapToGrid: input.snapToGrid,
    snapGrid,
    nodeOrigin: input.nodeOrigin,
  };
  const context = () => {
    const { lookup, parents } = adopt(nodes, input.nodeOrigin);
    return {
      geometry: {
        nodes: lookup as ReadonlyMap<string, unknown> as ReadonlyMap<string, InternalNode>,
        children: (id: string) => parents.get(id)?.keys() ?? [],
      },
      options: resizeOptions,
      viewport: input.viewport,
    };
  };
  const eventOf = (effects: readonly ResizeEffect[]): unknown =>
    effects.flatMap((effect) => (effect.type === 'event' ? [effect.detail] : []))[0] ?? null;
  const apply = (effects: readonly ResizeEffect[]): void => {
    for (const effect of effects) if (effect.type === 'changes') nodes = applyNodeChanges(nodes, effect.nodeChanges);
  };
  const started = resizeSession.start(
    { nodeId: 'n', control: input.control, sample: sampleAt(input.press) },
    context(),
  );
  if (!started) throw new Error('declined');
  let { state } = started;
  const frames = input.moves.map((at): Frame => {
    const step = resizeSession.move(state, sampleAt(at), context());
    ({ state } = step);
    apply(step.effects);
    return { event: eventOf(step.effects), nodes };
  });
  const ended = resizeSession.end(state, sampleAt(input.press), context());
  apply(ended.effects);
  return { start: eventOf(started.effects) as Rect, frames, end: eventOf(ended.effects), nodes };
}

const sampleAt = (container: XYPosition): PointerSample => ({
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
  target: {},
});

/**
 * The handlers of XYResizer and NodeResizeControl. With `corrected`, as the proposed decision has them.
 * `differs` says whether a frame came to a place where the two are not the same.
 */
function upstreamFrames(input: Input, corrected: boolean): { result: Frames; differs: boolean } {
  let nodes: readonly Node[] = input.nodes;
  let differs = false;
  const { control: position, resizeDirection } = input;
  const pointerAt = (at: XYPosition) => {
    const { x, y, zoom } = input.viewport;
    const pointer = geometry.pointToRendererPoint(at, [x, y, zoom]);
    const snapped = input.snapToGrid ? geometry.snapPosition(pointer, snapGrid) : pointer;
    return { ...pointer, xSnapped: snapped.x, ySnapped: snapped.y };
  };

  const { lookup: startLookup } = adopt(nodes, input.nodeOrigin);
  const node = startLookup.get('n');
  if (!node) throw new Error('no node');
  const width = node.measured.width ?? 0;
  const height = node.measured.height ?? 0;
  const own = node.origin ?? input.nodeOrigin;
  const parent = node.parentId === undefined ? undefined : startLookup.get(node.parentId);
  const corner = parent?.internals.positionAbsolute ?? { x: 0, y: 0 };
  let previous = {
    width,
    height,
    x: node.internals.positionAbsolute.x - corner.x + own[0] * width,
    y: node.internals.positionAbsolute.y - corner.y + own[1] * height,
  };
  const press = pointerAt(input.press);
  let start = { ...previous, pointerX: press.xSnapped, pointerY: press.ySnapped, aspectRatio: width / height };
  let extent = Array.isArray(node.extent) ? node.extent : undefined;
  if (parent && node.extent === 'parent') {
    extent = [
      [0, 0],
      [parent.measured.width ?? 0, parent.measured.height ?? 0],
    ];
  }
  let children: { id: string; position: XYPosition }[] = [];
  let childExtent: CoordinateExtent | undefined;
  for (const [id, child] of startLookup) {
    if (child.parentId !== 'n') continue;
    children.push({ id, position: { ...child.position } });
    if (child.extent !== 'parent' && !child.expandParent) continue;
    const x = previous.x + child.internals.positionAbsolute.x - node.internals.positionAbsolute.x;
    const y = previous.y + child.internals.positionAbsolute.y - node.internals.positionAbsolute.y;
    const [x2, y2] = [x + (child.measured.width ?? 0), y + (child.measured.height ?? 0)];
    childExtent = childExtent
      ? [
          [Math.min(x, childExtent[0][0]), Math.min(y, childExtent[0][1])],
          [Math.max(x2, childExtent[1][0]), Math.max(y2, childExtent[1][1])],
        ]
      : [
          [x, y],
          [x2, y2],
        ];
  }
  const startRect = { ...previous };

  const frames = input.moves.map((at): Frame => {
    const next = resizer.getDimensionsAfterResize(
      start,
      resizer.getControlDirection(position),
      pointerAt(at),
      input.limits,
      input.keepAspectRatio,
      own,
      extent,
      childExtent,
    );
    const { x: prevX, y: prevY, width: prevWidth, height: prevHeight } = previous;
    // Upstream keeps the size of the axis `resizeDirection` excludes, and moves the node and its children along it.
    if (resizeDirection === 'vertical' && (next.x !== prevX || next.width !== prevWidth)) {
      differs = true;
      if (corrected) Object.assign(next, { x: prevX, width: prevWidth });
    }
    if (resizeDirection === 'horizontal' && (next.y !== prevY || next.height !== prevHeight)) {
      differs = true;
      if (corrected) Object.assign(next, { y: prevY, height: prevHeight });
    }
    const isWidthChange = next.width !== prevWidth;
    const isHeightChange = next.height !== prevHeight;
    const isXPosChange = next.x !== prevX && isWidthChange;
    const isYPosChange = next.y !== prevY && isHeightChange;
    if (!isWidthChange && !isHeightChange) return { event: null, nodes };

    const size = {
      width: isWidthChange && resizeDirection !== 'vertical' ? next.width : prevWidth,
      height: isHeightChange && resizeDirection !== 'horizontal' ? next.height : prevHeight,
    };
    const change: Partial<XYPosition> = {};
    const candidate = { ...previous, ...size };
    const moved: typeof children = [];
    if (isXPosChange || isYPosChange || own[0] === 1 || own[1] === 1) {
      change.x = candidate.x = isXPosChange ? next.x : prevX;
      change.y = candidate.y = isYPosChange ? next.y : prevY;
      for (const child of children) {
        moved.push({
          id: child.id,
          position: {
            x: child.position.x - (next.x - prevX) + own[0] * (next.width - prevWidth),
            y: child.position.y - (next.y - prevY) + own[1] * (next.height - prevHeight),
          },
        });
      }
    }
    const nextStart = { ...start };
    const isThere = (value: number | undefined): value is number => value !== undefined && (corrected || value !== 0);
    if (parent && node.expandParent) {
      if (change.x === 0 || change.y === 0) differs = true;
      const xLimit = own[0] * size.width;
      if (isThere(change.x) && change.x < xLimit) {
        candidate.x = xLimit;
        nextStart.x = start.x - (change.x - xLimit);
      }
      const yLimit = own[1] * size.height;
      if (isThere(change.y) && change.y < yLimit) {
        candidate.y = yLimit;
        nextStart.y = start.y - (change.y - yLimit);
      }
    }
    const params = {
      ...candidate,
      direction: resizer.getResizeDirection({
        ...size,
        prevWidth,
        prevHeight,
        ...resizer.getControlDirection(position),
      }),
    };
    if (input.veto && !allows(params)) return { event: null, nodes };
    previous = candidate;
    start = nextStart;
    if (moved.length > 0) children = moved;

    const { lookup, parents } = adopt(nodes, input.nodeOrigin);
    const changes: NodeChange[] = [];
    const placed: { x: number | undefined; y: number | undefined } = { x: change.x, y: change.y };
    if (parent && node.expandParent) {
      const current = lookup.get('n');
      const inParent = {
        x: change.x ?? current?.position.x ?? 0,
        y: change.y ?? current?.position.y ?? 0,
      };
      // Upstream uses the origin of the parent for the rectangle of the node.
      const byParent = parent.origin ?? own;
      if (byParent[0] !== own[0] || byParent[1] !== own[1]) differs = true;
      const used = corrected ? own : byParent;
      const { positionAbsolute } = lookup.get(parent.id)?.internals ?? { positionAbsolute: { x: 0, y: 0 } };
      const rect = {
        x: inParent.x + (positionAbsolute.x - size.width * used[0]),
        y: inParent.y + (positionAbsolute.y - size.height * used[1]),
        ...size,
      };
      const expansion = graph.handleExpandParent(
        [{ id: 'n', parentId: parent.id, rect }],
        lookup,
        parents,
        input.nodeOrigin,
      );
      changes.push(...(expansion as NodeChange[]));
      placed.x = isThere(change.x) ? Math.max(own[0] * size.width, change.x) : undefined;
      placed.y = isThere(change.y) ? Math.max(own[1] * size.height, change.y) : undefined;
    }
    if (placed.x !== undefined && placed.y !== undefined) {
      changes.push({ id: 'n', type: 'position', position: { x: placed.x, y: placed.y } });
    }
    const setAttributes = !resizeDirection ? true : resizeDirection === 'horizontal' ? 'width' : 'height';
    changes.push({ id: 'n', type: 'dimensions', resizing: true, setAttributes, dimensions: size });
    changes.push(...moved.map((child) => ({ ...child, type: 'position' as const })));
    nodes = applyNodeChanges(nodes, changes);
    return { event: params, nodes };
  });
  const dimensions = { width: previous.width, height: previous.height };
  nodes = applyNodeChanges(nodes, [{ id: 'n', type: 'dimensions', resizing: false, dimensions }]);
  return { result: { start: startRect, frames, end: { ...previous }, nodes }, differs };
}

const maybe = <T>(value: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(value, { nil: undefined, freq: 2 });
const often = fc.constantFrom(true, false, false);

/** `p` around `n` and `s`, and `n` around `a` and `b`. `n` can also be a root. */
const family = fc
  .record({
    parent: fc.record({ position: point(-50, 50), origin: maybe(origin) }),
    node: fc.record({
      at: point(0, 60),
      origin: maybe(origin),
      extent: fc.constantFrom<Node['extent'][]>('parent', undefined, undefined, [
        [0, 0],
        [170, 140],
      ]),
      expandParent: often,
      isRoot: often,
    }),
    children: fc.tuple(
      ...['a', 'b'].map(() => fc.record({ position: point(0, 60), isBound: fc.boolean(), expandParent: often })),
    ),
  })
  .map(({ parent, node, children }): Node[] => [
    { id: 'p', data: {}, measured: { width: 200, height: 150 }, position: parent.position, ...definedOrigin(parent) },
    {
      id: 'n',
      data: {},
      measured: { width: 100, height: 80 },
      position: node.at,
      expandParent: node.expandParent,
      ...(node.extent ? { extent: node.extent } : {}),
      ...(node.isRoot ? {} : { parentId: 'p' }),
      ...definedOrigin(node),
    },
    { id: 's', data: {}, measured: { width: 20, height: 20 }, position: { x: 5, y: 5 }, parentId: 'p' },
    ...children.map(({ position, isBound, expandParent }, index): Node => ({
      id: index === 0 ? 'a' : 'b',
      data: {},
      measured: { width: 20, height: 10 },
      position,
      parentId: 'n',
      expandParent,
      ...(isBound ? { extent: 'parent' } : {}),
    })),
  ]);

const definedOrigin = ({ origin: value }: { origin: NodeOrigin | undefined }): { origin?: NodeOrigin } =>
  value ? { origin: value } : {};

const whole: fc.Arbitrary<Input> = fc.record({
  nodes: family,
  control,
  nodeOrigin: origin,
  viewport: fc.record({ x: length(-50, 50), y: length(-50, 50), zoom: fc.constantFrom(0.5, 1, 1.7, 3) }),
  press: point(0, 100),
  moves: fc.array(point(-150, 300), { minLength: 1, maxLength: 5 }),
  limits,
  keepAspectRatio: often,
  resizeDirection: fc.constantFrom<Input['resizeDirection'][]>(null, null, 'horizontal', 'vertical'),
  snapToGrid: fc.boolean(),
  veto: often,
});

describe('a whole resize against upstream', () => {
  // Not exact: when the size of an axis stays, its position can come out one rounding error away. Upstream
  // moves the children by that, although it leaves the node where it is.
  const options = { runs: 500, tolerance: 1e-9 };

  // Upstream as it is, wherever the proposed decision changes nothing.
  differential(
    'resize.session',
    whole.filter((input) => !upstreamFrames(input, false).differs),
    kernelFrames,
    (input) => upstreamFrames(input, false).result,
    options,
  );

  // Every input, against upstream with the corrections. It becomes a `deviation` once the decision has a number.
  differential('resize.session.corrected', whole, kernelFrames, (input) => upstreamFrames(input, true).result, options);
});
