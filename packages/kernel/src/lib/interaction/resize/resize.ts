/*
 * The resize session. Ported from xyflow packages/system/src/xyresizer/XYResizer.ts and
 * packages/react/src/additional-components/NodeResizer/NodeResizeControl.tsx at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0, without d3-drag, listeners and a store.
 */
import { invert } from '../../changes/index.js';
import { getBoundsOfBoxes, isCoordinateExtent, pointToRendererPoint } from '../../geometry/index.js';
import { expandParents } from '../../graph/index.js';
import type {
  Box,
  ControlPosition,
  CoordinateExtent,
  DimensionChange,
  InternalNode,
  KeySample,
  Node,
  NodeChange,
  NodeOrigin,
  PointerSample,
  PositionChange,
  Rect,
  ResizeParams,
  ResizeParamsWithDirection,
  SnapGrid,
  XYPosition,
} from '../../model/index.js';
import type { ChangesEffect, EventEffect, SessionContext, SessionProtocol, SessionStep } from '../session/index.js';
import {
  getControlDirection,
  getDimensionsAfterResize,
  getResizeDirection,
  type ResizeLimits,
  type ResizeStart,
} from './dimensions.js';
import type { ResizeModifier } from './resize-modifier.js';

/** What starts a resize session: a press on a control of a node. */
export type ResizeInput = Readonly<{ sample: PointerSample; nodeId: string; control: ControlPosition }>;

/** A resize without a pointer, by one step. */
export type ResizeStepInput = Readonly<{
  nodeId: string;
  control: ControlPosition;
  /** How far the control moves, in flow units. */
  delta: Readonly<XYPosition>;
  /** The key behind the step, for the events. */
  sample?: KeySample | null;
}>;

/** What a resize session asks about the flow. */
export type ResizeGeometry = Readonly<{
  /** Every node by id. */
  nodes: ReadonlyMap<string, InternalNode>;
  /** The ids of the children of a node. */
  children: (parentId: string) => Iterable<string>;
}>;

/** The options a resize session reads: those of the control, and those of the flow under their names. */
export type ResizeOptions = ResizeLimits &
  Readonly<{
    keepAspectRatio: boolean;
    /** The one dimension that may change. Both by default. */
    resizeDirection?: 'horizontal' | 'vertical' | undefined;
    /** Asked for every frame, with the node as it would be; `false` skips the frame. */
    shouldResize?: ((params: ResizeParamsWithDirection) => boolean) | undefined;
    snapToGrid: boolean;
    snapGrid: Readonly<SnapGrid>;
    nodeOrigin: Readonly<NodeOrigin>;
    /** Run on every frame, before the limits. */
    modifiers?: readonly ResizeModifier[] | undefined;
  }>;

/** The part of a resize state that exists while the node changes. Plain data, for the session only. */
export type ResizeProgress = Readonly<{
  /** The node and the pointer the size is computed from. */
  start: ResizeStart;
  /** Position and size of the node after the last frame. */
  rect: Readonly<Rect>;
  /** The area the node must stay in, relative to its parent. */
  extent: CoordinateExtent | undefined;
  /** The area the node must keep covering, for the children that are bound to it. */
  childExtent: CoordinateExtent | undefined;
  /** The positions of the children after the last frame, by id. */
  children: ReadonlyMap<string, Readonly<XYPosition>>;
  /** What the frames changed: the nodes as they were before, and the last change of each kind. */
  changed: Readonly<{
    before: ReadonlyMap<string, Node>;
    changes: ReadonlyMap<string, PositionChange | DimensionChange>;
  }>;
}>;

/** The state of a resize session. */
export type ResizeState = Readonly<{ nodeId: string; control: ControlPosition; pointerId: number | null }> &
  Readonly<{ status: 'active'; resize: ResizeProgress } | { status: 'ended' | 'cancelled'; resize: null }>;

/** What happened, under the names of the outputs. */
export type ResizeSessionEvent =
  EventEffect<'resizeStart' | 'resizeEnd', ResizeParams> | EventEffect<'resize', ResizeParamsWithDirection>;

/** Everything a resize session asks of the runtime. */
export type ResizeEffect = ChangesEffect | ResizeSessionEvent;

type Context = SessionContext<ResizeGeometry, ResizeOptions>;
type Step = SessionStep<ResizeState, ResizeEffect>;
type Active = Extract<ResizeState, { status: 'active' }>;
type Sample = PointerSample | KeySample | null;

const rest = (state: ResizeState): Step => ({ state, effects: [] });

const over = ({ nodeId, control, pointerId }: ResizeState, status: 'ended' | 'cancelled'): ResizeState => ({
  status,
  nodeId,
  control,
  pointerId,
  resize: null,
});

const changesEffect = (nodeChanges: readonly NodeChange[], live: boolean): ChangesEffect => ({
  type: 'changes',
  nodeChanges,
  edgeChanges: [],
  live,
});

function getPointer(sample: PointerSample, { options, viewport }: Context): XYPosition {
  const { x, y, zoom } = viewport;
  return pointToRendererPoint(sample.container, [x, y, zoom], options.snapToGrid, options.snapGrid);
}

const parentOf = (node: InternalNode, { geometry }: Context): InternalNode | undefined =>
  node.parentId ? geometry.nodes.get(node.parentId) : undefined;

const childrenOf = (parentId: string, { geometry }: Context): InternalNode[] =>
  Array.from(geometry.children(parentId)).flatMap((id) => geometry.nodes.get(id) ?? []);

/** The area a node must stay in, relative to its parent. */
function getExtent(node: InternalNode, parent: InternalNode | undefined): CoordinateExtent | undefined {
  if (isCoordinateExtent(node.extent)) return node.extent;
  const { width, height } = parent?.measured ?? {};
  if (node.extent !== 'parent' || width === undefined || height === undefined) return undefined;
  return [
    [0, 0],
    [width, height],
  ];
}

/** The box around the children that are bound to a node, measured from the same point as its `position`. */
function getChildExtent(
  node: InternalNode,
  children: readonly InternalNode[],
  position: Readonly<XYPosition>,
): CoordinateExtent | undefined {
  const corner = node.internals.positionAbsolute;
  let bounds: Box | undefined;
  for (const { extent, expandParent, internals, measured } of children) {
    if (extent !== 'parent' && !expandParent) continue;
    const x = position.x + internals.positionAbsolute.x - corner.x;
    const y = position.y + internals.positionAbsolute.y - corner.y;
    const box = { x, y, x2: x + (measured.width ?? 0), y2: y + (measured.height ?? 0) };
    bounds = bounds ? getBoundsOfBoxes(bounds, box) : box;
  }
  return (
    bounds && [
      [bounds.x, bounds.y],
      [bounds.x2, bounds.y2],
    ]
  );
}

/** Takes the node as it is drawn; `null` when there is none. */
function begin(
  { nodeId, control }: Readonly<{ nodeId: string; control: ControlPosition }>,
  pointer: Readonly<XYPosition>,
  sample: Sample,
  context: Context,
): SessionStep<Active, ResizeEffect> | null {
  const { geometry, options } = context;
  const node = geometry.nodes.get(nodeId);
  if (!node) return null;
  const width = node.measured.width ?? 0;
  const height = node.measured.height ?? 0;
  const origin = node.origin ?? options.nodeOrigin;
  const parent = parentOf(node, context);
  const corner = parent?.internals.positionAbsolute ?? { x: 0, y: 0 };
  // Not `node.position`: an extent can hold the node somewhere else.
  const rect: Rect = {
    x: node.internals.positionAbsolute.x - corner.x + origin[0] * width,
    y: node.internals.positionAbsolute.y - corner.y + origin[1] * height,
    width,
    height,
  };
  const children = childrenOf(nodeId, context);
  return {
    state: {
      status: 'active',
      nodeId,
      control,
      pointerId: sample?.kind === 'pointer' ? sample.pointerId : null,
      resize: {
        start: { ...rect, pointerX: pointer.x, pointerY: pointer.y, aspectRatio: width / height },
        rect,
        extent: getExtent(node, parent),
        childExtent: getChildExtent(node, children, rect),
        children: new Map(children.map(({ id, position }) => [id, { ...position }])),
        changed: { before: new Map(), changes: new Map() },
      },
    },
    effects: [{ type: 'event', name: 'resizeStart', detail: { ...rect }, sample }],
  };
}

/** The positions that keep the children of a node where they are while its corner moves. */
function holdChildren(
  children: ResizeProgress['children'],
  previous: Readonly<Rect>,
  next: Readonly<Rect>,
  origin: Readonly<NodeOrigin>,
): ResizeProgress['children'] {
  // The corner moves by the change of the position, less what the origin takes of the new size.
  return new Map(
    Array.from(children, ([id, { x, y }]) => [
      id,
      {
        x: x - (next.x - previous.x) + origin[0] * (next.width - previous.width),
        y: y - (next.y - previous.y) + origin[1] * (next.height - previous.height),
      },
    ]),
  );
}

/** The changes that make the parent of a node grow around it. */
function getExpansion(
  { id }: InternalNode,
  parent: InternalNode,
  origin: Readonly<NodeOrigin>,
  { x, y, width, height }: Readonly<Rect>,
  context: Context,
): (PositionChange | DimensionChange)[] {
  const corner = parent.internals.positionAbsolute;
  const rect = { x: x + (corner.x - width * origin[0]), y: y + (corner.y - height * origin[1]), width, height };
  const siblings = childrenOf(parent.id, context);
  const family = new Map([parent, ...siblings].map((member) => [member.id, member]));
  return expandParents([{ id, parentId: parent.id, rect }], family, context.options.nodeOrigin);
}

/** Remembers what a frame changes, so that `cancel` can take it back. */
function remember(
  { before, changes }: ResizeProgress['changed'],
  frame: readonly (PositionChange | DimensionChange)[],
  nodes: ResizeGeometry['nodes'],
): ResizeProgress['changed'] {
  const nextBefore = new Map(before);
  const nextChanges = new Map(changes);
  for (const change of frame) {
    const node = nodes.get(change.id);
    if (node && !before.has(change.id)) nextBefore.set(change.id, node.internals.userNode);
    nextChanges.set(`${change.type} ${change.id}`, change);
  }
  return { before: nextBefore, changes: nextChanges };
}

/** What the modifiers make of a frame, inside every limit. */
function modify(
  wanted: Readonly<Rect>,
  modifiers: readonly ResizeModifier[],
  input: Parameters<typeof getDimensionsAfterResize>[0],
  node: InternalNode,
  sample: Sample,
  context: Context,
): Readonly<Rect> {
  const { start, direction, pointer, keepAspectRatio, nodeOrigin } = input;
  const { geometry, options, viewport } = context;
  const corner = parentOf(node, context)?.internals.positionAbsolute ?? { x: 0, y: 0 };
  const onCanvas = ({ x, y, width, height }: Readonly<Rect>): Rect => ({
    x: corner.x + x - nodeOrigin[0] * width,
    y: corner.y + y - nodeOrigin[1] * height,
    width,
    height,
  });
  const { affectsX, affectsY } = direction;
  const { resizeDirection } = options;
  const first = onCanvas(start);
  // An axis that may not change is not offered as changed.
  const before = onCanvas({
    ...wanted,
    ...(resizeDirection === 'vertical' && { x: start.x, width: start.width }),
    ...(resizeDirection === 'horizontal' && { y: start.y, height: start.height }),
  });
  const about = {
    nodeId: node.id,
    nodes: geometry.nodes,
    start: first,
    keepAspectRatio,
    pointer: sample?.kind === 'pointer' ? pointer : null,
    viewport,
  };
  const after = modifiers.reduce<Readonly<Rect>>((rect, modifier) => modifier(rect, about), before);
  if (after === before) return wanted;
  // The control goes to where the modifiers have put its sides, and everything that limits it counts again.
  return getDimensionsAfterResize({
    ...input,
    start: { ...start, pointerX: 0, pointerY: 0 },
    pointer: {
      x: after.x - first.x + (affectsX ? 0 : after.width - first.width),
      y: after.y - first.y + (affectsY ? 0 : after.height - first.height),
    },
    isExact: true,
  });
}

/** One frame: the node with its control at a point of the flow. */
function resizeTo(state: Active, pointer: Readonly<XYPosition>, sample: Sample, context: Context): Step {
  const { geometry, options } = context;
  const { nodeId, resize } = state;
  const { start, rect: previous } = resize;
  const node = geometry.nodes.get(nodeId);
  if (!node) return rest(over(state, 'ended'));
  const origin = node.origin ?? options.nodeOrigin;
  const direction = getControlDirection(state.control);
  const input = {
    start,
    direction,
    pointer,
    limits: options,
    // A node without a size has no ratio to keep.
    keepAspectRatio: options.keepAspectRatio && start.width > 0 && start.height > 0,
    nodeOrigin: origin,
    extent: resize.extent,
    childExtent: resize.childExtent,
  };
  let wanted = getDimensionsAfterResize(input);
  if (options.modifiers?.length) wanted = modify(wanted, options.modifiers, input, node, sample, context);
  // An axis that may not change keeps its size and its position.
  const { resizeDirection } = options;
  const isWidthChange = resizeDirection !== 'vertical' && wanted.width !== previous.width;
  const isHeightChange = resizeDirection !== 'horizontal' && wanted.height !== previous.height;
  if (!isWidthChange && !isHeightChange) return rest(state);
  const next: Readonly<Rect> = {
    x: isWidthChange ? wanted.x : previous.x,
    y: isHeightChange ? wanted.y : previous.y,
    width: isWidthChange ? wanted.width : previous.width,
    height: isHeightChange ? wanted.height : previous.height,
  };
  // A node placed by its far corner can reach past its parent also when its position stays.
  const isMoved = next.x !== previous.x || next.y !== previous.y || origin[0] === 1 || origin[1] === 1;

  const children = isMoved ? holdChildren(resize.children, previous, next, origin) : resize.children;
  let rect = next;
  let nextStart = start;
  const parent = node.expandParent ? parentOf(node, context) : undefined;
  const expansion = parent ? getExpansion(node, parent, origin, next, context) : [];
  if (parent && isMoved) {
    // The parent grows to the left or the top instead, so the node stays at its corner.
    rect = { ...next, x: Math.max(next.x, origin[0] * next.width), y: Math.max(next.y, origin[1] * next.height) };
    nextStart = { ...start, x: start.x - (next.x - rect.x), y: start.y - (next.y - rect.y) };
  }

  const params = { ...rect, direction: getResizeDirection(rect, previous, direction) };
  if (options.shouldResize?.(params) === false) return rest(state);

  const nodeChanges: (PositionChange | DimensionChange)[] = [
    ...expansion,
    ...(isMoved ? [{ id: nodeId, type: 'position' as const, position: { x: rect.x, y: rect.y } }] : []),
    {
      id: nodeId,
      type: 'dimensions',
      resizing: true,
      setAttributes: resizeDirection ? (resizeDirection === 'horizontal' ? 'width' : 'height') : true,
      dimensions: { width: rect.width, height: rect.height },
    },
    ...(isMoved ? Array.from(children) : [])
      .filter(([id]) => geometry.nodes.has(id))
      .map(([id, at]) => ({ id, type: 'position' as const, position: at })),
  ];
  const changed = remember(resize.changed, nodeChanges, geometry.nodes);
  return {
    state: { ...state, resize: { ...resize, start: nextStart, rect, children, changed } },
    effects: [{ type: 'event', name: 'resize', detail: params, sample }, changesEffect(nodeChanges, true)],
  };
}

/** Ends a resize with the node as the last frame left it. */
function finish(state: Active, sample: Sample, { geometry }: Context): Step {
  const { nodeId, resize } = state;
  const ended = over(state, 'ended');
  if (!geometry.nodes.has(nodeId)) return rest(ended);
  const { width, height } = resize.rect;
  return {
    state: ended,
    effects: [
      { type: 'event', name: 'resizeEnd', detail: { ...resize.rect }, sample },
      changesEffect([{ id: nodeId, type: 'dimensions', resizing: false, dimensions: { width, height } }], false),
    ],
  };
}

/**
 * The resize session: a pressed control of a node.
 *
 * - `start` declines another button than the first, a press with the control key, which is a right
 *   click on some platforms, and an unknown node. There is no threshold: the press begins the resize.
 * - Samples of another pointer change nothing. When the node is gone the session ends without an event.
 * - `end` sets `resizing` back to `false`. Where the pointer went up does not count.
 * - `cancel` restores the node, its children, and what a growing parent changed. It yields no event.
 * - `tick` does nothing: a viewport that moves counts from the next `move`.
 *
 * @example
 * ```ts
 * const started = resizeSession.start({ nodeId: 'a', control: 'bottom-right', sample }, context);
 * if (started) {
 *   const moved = resizeSession.move(started.state, nextSample, context);
 *   const { effects } = resizeSession.end(moved.state, lastSample, context);
 * }
 * ```
 */
export const resizeSession: SessionProtocol<
  ResizeInput,
  ResizeState,
  ResizeGeometry,
  ResizeOptions,
  ResizeEffect,
  PointerSample
> = {
  start: (input, context) => {
    const { sample } = input;
    if (sample.button !== 0 || sample.modifiers.control) return null;
    return begin(input, getPointer(sample, context), sample, context);
  },

  move: (state, sample, context) =>
    state.status === 'active' && sample.pointerId === state.pointerId
      ? resizeTo(state, getPointer(sample, context), sample, context)
      : rest(state),

  end: (state, sample, context) =>
    state.status === 'active' && sample.pointerId === state.pointerId ? finish(state, sample, context) : rest(state),

  cancel: (state, { geometry }) => {
    if (state.status !== 'active') return rest(state);
    const { before, changes } = state.resize.changed;
    const left = Array.from(before.values()).filter(({ id }) => geometry.nodes.has(id));
    const restoring = invert(changes.values(), left);
    return {
      state: over(state, 'cancelled'),
      effects: restoring.length > 0 ? [changesEffect(restoring, false)] : [],
    };
  },

  tick: rest,
};

/**
 * Resizes a node by one step, for the arrow keys: a whole resize whose control moves by `delta`, with
 * the limits, the aspect ratio, the extents and the veto of a resize with a pointer. The step is not
 * snapped to the grid, and like a pointer it counts in whole flow units.
 *
 * @param input - the node, its control and the step
 * @param context - what the runtime knows
 * @returns the effects of the resize from its start to its end, or nothing when the node is unknown or
 *   the step changes nothing
 * @example
 * ```ts
 * const effects = resizeNode({ nodeId: 'a', control: 'right', delta: { x: 5, y: 0 } }, context);
 * ```
 */
export function resizeNode(
  { delta, sample = null, ...input }: ResizeStepInput,
  context: SessionContext<ResizeGeometry, ResizeOptions>,
): readonly ResizeEffect[] {
  const started = begin(input, { x: 0, y: 0 }, sample, context);
  if (!started) return [];
  const moved = resizeTo(started.state, delta, sample, context);
  if (moved.state.status !== 'active' || moved.effects.length === 0) return [];
  return [...started.effects, ...moved.effects, ...finish(moved.state, sample, context).effects];
}
