/*
 * The select session: the marquee. Ported from xyflow packages/react/src/container/Pane/index.tsx at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0.
 */
import { pointToRendererPoint, rectToRendererRect, rendererPointToPoint } from '../../geometry/index.js';
import {
  SelectionMode,
  type Dimensions,
  type EdgeBase,
  type InternalNode,
  type NodeConnection,
  type PointerSample,
  type Rect,
  type SelectionRect,
  type Transform,
  type Viewport,
  type XYPosition,
} from '../../model/index.js';
import { getNodesInViewport, type SpatialIndex } from '../../spatial/index.js';
import { calcAutoPan } from '../../viewport/index.js';
import type {
  AutoPanEffect,
  ChangesEffect,
  EventEffect,
  SessionContext,
  SessionProtocol,
  SessionStep,
} from '../session/index.js';
import { clearSelection, replaceSelection, type SelectedIds, type SelectionChanges } from './selection.js';

/** What starts a select session: a press, on the pane or anywhere while the selection key is held. */
export type SelectInput = Readonly<{ sample: PointerSample }>;

/** What a select session asks about the flow. */
export type SelectGeometry = Readonly<{
  /** Every node, with entries as `getNodeEntry` makes them. */
  nodes: SpatialIndex<InternalNode>;
  /** The connections of a node, whatever handle they are at. */
  connections: (nodeId: string) => Iterable<Pick<NodeConnection, 'edgeId'>>;
  /** An edge, with the default options filled in. */
  edge: (edgeId: string) => Readonly<Pick<EdgeBase, 'selectable'>> | undefined;
  /** What is selected now, with the changes of the previous step applied. */
  selected: SelectedIds;
  /** The size of the pane, for auto-pan. */
  size: Readonly<Dimensions>;
}>;

/** The options a select session reads, named as those of the flow. */
export type SelectOptions = Readonly<{
  /** No marquee starts while it is off. */
  elementsSelectable: boolean;
  /** Whether a node has to be inside the marquee or only overlap it. */
  selectionMode: SelectionMode;
  /** How far the pointer moves before the marquee begins, in screen pixels. */
  paneDragThreshold: number;
  /** Whether the selection key is held. The first movement then begins the marquee. */
  selectionKeyPressed: boolean;
  autoPanOnSelection: boolean;
  autoPanSpeed: number;
}>;

/** The marquee while it is drawn. */
export type Marquee = Readonly<{
  /** The rectangle to show, in screen pixels relative to the pane; `startX` and `startY` are in flow coordinates. */
  rect: Readonly<SelectionRect>;
  /** The same rectangle in flow coordinates. */
  flowRect: Readonly<Rect>;
  /** The nodes in the rectangle and their edges. */
  selection: SelectedIds;
  /** What was selected before the marquee began; `cancel` puts it back. */
  previous: SelectedIds;
  /** The pointer relative to the pane, in screen pixels. */
  pointer: Readonly<XYPosition>;
  /** The velocity last asked for. */
  autoPan: Readonly<XYPosition> | null;
}>;

/** The state of a select session. It is `pending` until the pointer has passed the threshold. */
export type SelectState = Readonly<{
  pointerId: number;
  /** Where the pointer went down, in flow coordinates. This corner of the marquee stays there. */
  start: Readonly<XYPosition>;
}> &
  Readonly<{ status: 'active'; marquee: Marquee } | { status: 'pending' | 'ended' | 'cancelled'; marquee: null }>;

/**
 * What happened, under the names of the outputs. The end says what the marquee selected, which is
 * nothing after `cancel`: with a node in it the nodes-selection box is shown.
 */
export type SelectEvent = EventEffect<'selectionStart', null> | EventEffect<'selectionEnd', SelectedIds>;

/** Everything a select session asks of the runtime. */
export type SelectEffect = ChangesEffect | AutoPanEffect | SelectEvent;

type Context = SessionContext<SelectGeometry, SelectOptions>;
type Step = SessionStep<SelectState, SelectEffect>;
type Active = Extract<SelectState, { status: 'active' }>;

const emptySelection: SelectedIds = { nodeIds: [], edgeIds: [] };

const rest = (state: SelectState): Step => ({ state, effects: [] });

const over = ({ pointerId, start }: SelectState, status: 'ended' | 'cancelled'): SelectState => ({
  status,
  pointerId,
  start,
  marquee: null,
});

const transformOf = ({ x, y, zoom }: Readonly<Viewport>): Transform => [x, y, zoom];

/** The effect of some changes, or none when there are none. */
const changesEffects = ({ nodeChanges, edgeChanges }: SelectionChanges, live: boolean): ChangesEffect[] =>
  nodeChanges.length > 0 || edgeChanges.length > 0 ? [{ type: 'changes', nodeChanges, edgeChanges, live }] : [];

/** Whether two lists without duplicates hold the same ids. */
function hasSameIds(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const ids = new Set(a);
  return b.every((id) => ids.has(id));
}

/** The nodes in the rectangle and every selectable edge attached to one of them. */
function select(rect: Readonly<Rect>, { geometry, options, viewport }: Context): SelectedIds {
  const isPartial = options.selectionMode === SelectionMode.Partial;
  const nodes = getNodesInViewport(geometry.nodes, rect, transformOf(viewport), isPartial, true);
  const edgeIds = new Set<string>();
  for (const { id } of nodes) {
    for (const { edgeId } of geometry.connections(id)) {
      const edge = geometry.edge(edgeId);
      // An edge without the field is selectable: no marquee starts while `elementsSelectable` is off.
      if (edge && edge.selectable !== false) edgeIds.add(edgeId);
    }
  }
  return { nodeIds: nodes.map(({ id }) => id), edgeIds: [...edgeIds] };
}

/** The velocity to pan with while the pointer is here, `null` for none. */
function autoPanAt(pointer: Readonly<XYPosition>, { geometry, options }: Context): XYPosition | null {
  if (!options.autoPanOnSelection) return null;
  const [x, y] = calcAutoPan(pointer, geometry.size, options.autoPanSpeed);
  return x === 0 && y === 0 ? null : { x, y };
}

/**
 * One frame: the rectangle from the start to the pointer, what is in it, and what that changes.
 *
 * @param last - the marquee before this frame
 * @param selected - what is selected at this moment
 */
function draw(
  { pointerId, start }: SelectState,
  last: Pick<Marquee, 'selection' | 'previous' | 'autoPan'>,
  pointer: Readonly<XYPosition>,
  selected: SelectedIds,
  context: Context,
): SessionStep<Active, SelectEffect> {
  const transform = transformOf(context.viewport);
  const corner = rendererPointToPoint(start, transform);
  const rect: SelectionRect = {
    startX: start.x,
    startY: start.y,
    x: Math.min(pointer.x, corner.x),
    y: Math.min(pointer.y, corner.y),
    width: Math.abs(pointer.x - corner.x),
    height: Math.abs(pointer.y - corner.y),
  };
  const found = select(rect, context);
  const hasSameNodes = hasSameIds(last.selection.nodeIds, found.nodeIds);
  const hasSameEdges = hasSameIds(last.selection.edgeIds, found.edgeIds);
  const effects: SelectEffect[] = changesEffects(
    // As upstream, each list is left alone until the marquee finds something else in it. What the
    // application did to the selection in the meantime is overruled only then.
    replaceSelection(selected, {
      nodeIds: hasSameNodes ? selected.nodeIds : found.nodeIds,
      edgeIds: hasSameEdges ? selected.edgeIds : found.edgeIds,
    }),
    true,
  );
  const autoPan = autoPanAt(pointer, context);
  if (autoPan?.x !== last.autoPan?.x || autoPan?.y !== last.autoPan?.y) {
    effects.push({ type: 'autoPan', velocity: autoPan });
  }
  const marquee: Marquee = {
    rect,
    flowRect: rectToRendererRect(rect, transform),
    selection: found,
    previous: last.previous,
    pointer,
    autoPan,
  };
  return { state: { status: 'active', pointerId, start, marquee }, effects };
}

/**
 * The select session: a rectangle drawn from the press to the pointer, which selects the nodes in it and
 * the edges attached to them.
 *
 * - **Start.** The session declines a button other than the first, a press inside a no-key boundary, and
 *   every press while `elementsSelectable` is off. Whether a press on the pane belongs to the marquee or
 *   to panning is a rule of the input, not of this session. It is `pending` until the pointer is further
 *   from the press than `paneDragThreshold`; a session that ends before that was a click.
 * - **Drawing.** The previous selection is cleared, then every frame selects what is in the rectangle.
 *   A frame that finds the same nodes and edges as the one before has no changes. The rectangle to show
 *   is in the state.
 * - **Viewport.** Call `tick` whenever the viewport moved: the start stays at its place in the flow, and
 *   what comes under the rectangle is selected.
 * - **End.** The selection stays as the last frame left it. `cancel` restores the one from before.
 *
 * Samples of another pointer change nothing.
 *
 * @example
 * ```ts
 * const started = selectSession.start({ sample: press }, context);
 * if (started) {
 *   const { state, effects } = selectSession.move(started.state, nextSample, context);
 *   show(state.marquee?.rect);
 * }
 * ```
 */
export const selectSession: SessionProtocol<
  SelectInput,
  SelectState,
  SelectGeometry,
  SelectOptions,
  SelectEffect,
  PointerSample
> = {
  start: ({ sample }, { options, viewport }) => {
    if (sample.button !== 0 || sample.target.noKey || !options.elementsSelectable) return null;
    const start = pointToRendererPoint(sample.container, transformOf(viewport));
    return rest({ status: 'pending', pointerId: sample.pointerId, start, marquee: null });
  },

  move: (state, sample, context) => {
    if (sample.pointerId !== state.pointerId) return rest(state);
    const { geometry, options, viewport } = context;
    const pointer = { ...sample.container };
    if (state.status === 'active') return draw(state, state.marquee, pointer, geometry.selected, context);
    if (state.status !== 'pending') return rest(state);
    const corner = rendererPointToPoint(state.start, transformOf(viewport));
    const threshold = options.selectionKeyPressed ? 0 : options.paneDragThreshold;
    if (Math.hypot(pointer.x - corner.x, pointer.y - corner.y) <= threshold) return rest(state);
    const begun = { selection: emptySelection, previous: geometry.selected, autoPan: null };
    const frame = draw(state, begun, pointer, emptySelection, context);
    return {
      state: frame.state,
      effects: [
        ...changesEffects(clearSelection(geometry.selected), true),
        { type: 'event', name: 'selectionStart', detail: null, sample },
        ...frame.effects,
      ],
    };
  },

  end: (state, sample) => {
    if (sample.pointerId !== state.pointerId) return rest(state);
    if (state.status !== 'active') return rest(state.status === 'pending' ? over(state, 'ended') : state);
    // What the last frame found counts, not where the pointer went up, as upstream.
    const { selection, autoPan } = state.marquee;
    const effects: SelectEffect[] = [{ type: 'event', name: 'selectionEnd', detail: selection, sample }];
    if (autoPan) effects.push({ type: 'autoPan', velocity: null });
    return { state: over(state, 'ended'), effects };
  },

  cancel: (state, { geometry }) => {
    if (state.status !== 'active') return rest(state.status === 'pending' ? over(state, 'cancelled') : state);
    const { previous, autoPan } = state.marquee;
    const effects: SelectEffect[] = [
      ...changesEffects(replaceSelection(geometry.selected, previous), false),
      { type: 'event', name: 'selectionEnd', detail: emptySelection, sample: null },
    ];
    if (autoPan) effects.push({ type: 'autoPan', velocity: null });
    return { state: over(state, 'cancelled'), effects };
  },

  tick: (state, _tick, context) =>
    state.status === 'active'
      ? draw(state, state.marquee, state.marquee.pointer, context.geometry.selected, context)
      : rest(state),
};
