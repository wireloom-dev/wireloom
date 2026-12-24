/*
 * The drag session. Ported from xyflow packages/system/src/xydrag/XYDrag.ts at
 * 510a0c407862637b4ee4e8c43ef17174e770fce0, without d3-drag, listeners, timers and a store.
 */
import { invert } from '../../changes/index.js';
import { pointToRendererPoint, snapPosition } from '../../geometry/index.js';
import { getAncestorIds, getNodeExtent } from '../../graph/index.js';
import type {
  DimensionChange,
  Dimensions,
  Node,
  NodeChange,
  PointerSample,
  PositionChange,
  Viewport,
  XYPosition,
} from '../../model/index.js';
import { calcAutoPan, constrainAutoPan } from '../../viewport/index.js';
import type {
  AutoPanEffect,
  ChangesEffect,
  EventEffect,
  SessionContext,
  SessionProtocol,
  SessionStep,
} from '../session/index.js';
import {
  getDragItemExtent,
  getDragItems,
  getEventNodes,
  getGroupBox,
  isDraggable,
  isNotEmpty,
  type DragEventNodes,
  type DraggedNode,
  type DraggedNodes,
  type DragItem,
} from './drag-items.js';
import {
  getMoveChanges,
  moveDragged,
  type MoveChanges,
  type MoveNodesGeometry,
  type MoveNodesOptions,
} from './positions.js';

/** What starts a drag session. */
export type DragInput = Readonly<{
  sample: PointerSample;
  /** The pressed node, `null` for the nodes-selection box. */
  nodeId: string | null;
}>;

/** What a drag session asks about the flow. */
export type DragGeometry = MoveNodesGeometry &
  Readonly<{
    /** The size of the pane, for auto-pan. */
    size: Readonly<Dimensions>;
  }>;

/** The options a drag session reads, named as those of the flow. */
export type DragOptions = MoveNodesOptions &
  Readonly<{
    /** How far the pointer moves before the drag begins, in screen pixels. With 0 the press begins it. */
    nodeDragThreshold: number;
    /** Whether the multi-selection key is held. An unselected node then takes the selection along. */
    multiSelectionActive: boolean;
    autoPanOnNodeDrag: boolean;
    autoPanSpeed: number;
  }>;

/** The part of a drag state that exists while nodes move. Plain data, for the session only. */
export type DragProgress = Readonly<{
  items: readonly DragItem[];
  /** Where the nodes were last moved to: the pointer relative to the pane, in screen pixels. */
  container: Readonly<XYPosition>;
  /** The same point in flow coordinates. */
  pointer: Readonly<XYPosition>;
  /** Whether any frame changed a position. */
  moved: boolean;
  /** The velocity last asked for. */
  autoPan: Readonly<XYPosition> | null;
  /** What growing parents changed: the nodes as they were before, and the last change of each kind. */
  expanded: Readonly<{
    before: ReadonlyMap<string, Node>;
    changes: ReadonlyMap<string, PositionChange | DimensionChange>;
  }>;
}>;

/** The state of a drag session. It is `pending` until the pointer has passed the threshold. */
export type DragState = Readonly<{
  /** The pressed node, `null` for the nodes-selection box. */
  nodeId: string | null;
  press: PointerSample;
}> &
  Readonly<{ status: 'active'; drag: DragProgress } | { status: 'pending' | 'ended' | 'cancelled'; drag: null }>;

/**
 * What happened, under the names of the outputs. A drag of the nodes-selection box reports both: the
 * node events, with the first node, and the selection events.
 */
export type DragSessionEvent =
  | EventEffect<'nodeDragStart' | 'nodeDrag' | 'nodeDragStop', DragEventNodes>
  | EventEffect<'selectionDragStart' | 'selectionDrag' | 'selectionDragStop', Pick<DragEventNodes, 'nodes'>>;

/** Everything a drag session asks of the runtime. */
export type DragEffect = ChangesEffect | AutoPanEffect | DragSessionEvent;

type Context = SessionContext<DragGeometry, DragOptions>;
type Step = SessionStep<DragState, DragEffect>;
type Active = Extract<DragState, { status: 'active' }>;
/** A step of a drag that goes on, with its nodes. */
type Frame = Readonly<{ state: Active; dragged: DraggedNodes; effects: readonly DragEffect[] }>;

const rest = (state: DragState): Step => ({ state, effects: [] });

const isSamePoint = (a: Readonly<XYPosition> | null, b: Readonly<XYPosition> | null): boolean =>
  a?.x === b?.x && a?.y === b?.y;

const toFlow = (container: Readonly<XYPosition>, { x, y, zoom }: Readonly<Viewport>): XYPosition =>
  pointToRendererPoint(container, [x, y, zoom]);

/** Whether the pressed part can be dragged now. The box can, as long as there is something in it. */
function canDrag(nodeId: string | null, { geometry, options }: Context): boolean {
  if (nodeId === null) return true;
  const node = geometry.nodes.get(nodeId);
  return !!node && isDraggable(node, options.nodesDraggable);
}

const changesEffect = ({ positions, expansion }: MoveChanges, live: boolean): ChangesEffect => ({
  type: 'changes',
  nodeChanges: [...positions, ...expansion],
  edgeChanges: [],
  live,
});

function eventEffects(
  phase: 'Start' | '' | 'Stop',
  nodeId: string | null,
  dragged: DraggedNodes,
  sample: PointerSample | null,
  { geometry }: Context,
): DragSessionEvent[] {
  const pressed = nodeId === null ? undefined : geometry.nodes.get(nodeId);
  const detail = getEventNodes(dragged, pressed, phase !== 'Stop');
  const events: DragSessionEvent[] = [{ type: 'event', name: `nodeDrag${phase}`, detail, sample }];
  if (nodeId === null) {
    events.push({ type: 'event', name: `selectionDrag${phase}`, detail: { nodes: detail.nodes }, sample });
  }
  return events;
}

/** The dragged nodes that are still there, or `null` when the pressed one or all of them are gone. */
function findDragged({ nodeId, drag }: Active, { geometry: { nodes } }: Context): DraggedNodes | null {
  if (nodeId !== null && !nodes.has(nodeId)) return null;
  const dragged = remaining(drag, nodes);
  return isNotEmpty(dragged) ? dragged : null;
}

const remaining = ({ items }: DragProgress, nodes: DragGeometry['nodes']): DraggedNode[] =>
  items.flatMap((item) => {
    const node = nodes.get(item.id);
    return node ? [{ item, node }] : [];
  });

function finish(state: Active, status: 'ended' | 'cancelled', effects: readonly DragEffect[]): Step {
  const { nodeId, press, drag } = state;
  return {
    state: { status, nodeId, press, drag: null },
    effects: drag.autoPan ? [...effects, { type: 'autoPan', velocity: null }] : effects,
  };
}

/** Ends a drag whose nodes were removed. What is left stays where it is; no event says so, as upstream. */
function abandon(state: Active, context: Context): Step {
  const left = remaining(state.drag, context.geometry.nodes);
  const isDirty = state.drag.moved && left.length > 0;
  return finish(state, 'ended', isDirty ? [changesEffect(getMoveChanges(left, false, context), false)] : []);
}

/** Takes the nodes; `null` when there is none to take. */
function begin({ nodeId, press }: DragState, sample: PointerSample, context: Context): Frame | null {
  if (!canDrag(nodeId, context)) return null;
  const { geometry, options, viewport } = context;
  const { nodes } = geometry;

  const isUnselected = nodeId !== null && !nodes.get(nodeId)?.selected;
  const container = { ...sample.container };
  // The nodes keep their distance to this point, not to the one of the press, as upstream.
  const pointer = toFlow(container, viewport);
  const taken = getDragItems(
    nodes,
    options.nodesDraggable,
    pointer,
    nodeId,
    isUnselected && !options.multiSelectionActive,
  );
  // Upstream moves a selected node below the pressed one a second time when the multi-selection key is held.
  const items = isUnselected ? taken.filter(({ id }) => !getAncestorIds(id, nodes).includes(nodeId)) : taken;
  const drag: DragProgress = {
    items,
    container,
    pointer,
    moved: false,
    autoPan: null,
    expanded: { before: new Map(), changes: new Map() },
  };
  const dragged = remaining(drag, nodes);
  if (!isNotEmpty(dragged)) return null;
  return {
    state: { status: 'active', nodeId, press, drag },
    dragged,
    effects: eventEffects('Start', nodeId, dragged, sample, context),
  };
}

/** Remembers what growing parents change, so that `cancel` can take it back. */
function remember(
  expanded: DragProgress['expanded'],
  expansion: MoveChanges['expansion'],
  items: readonly DragItem[],
  nodes: DragGeometry['nodes'],
): DragProgress['expanded'] {
  if (expansion.length === 0) return expanded;
  const before = new Map(expanded.before);
  const changes = new Map(expanded.changes);
  const own = new Set(items.map(({ id }) => id));
  for (const change of expansion) {
    const node = nodes.get(change.id);
    // A dragged node goes back to where the drag began.
    if (!node || own.has(change.id)) continue;
    if (!before.has(change.id)) before.set(change.id, node.internals.userNode);
    changes.set(`${change.type} ${change.id}`, change);
  }
  return { before, changes };
}

/** Moves the nodes so that they keep their distance to a point of the pane. */
function moveTo(
  state: Active,
  previous: DraggedNodes,
  container: Readonly<XYPosition>,
  sample: PointerSample | null,
  context: Context,
): Frame {
  const { nodeId, drag } = state;
  const { nodes } = context.geometry;
  const pointer = toFlow(container, context.viewport);
  const { dragged, moved } = moveDragged(previous, pointer, pointer, context);
  const items = dragged.map(({ item }) => item);
  const followed: DragProgress = { ...drag, items, container: { ...container }, pointer };
  if (!moved) return { state: { ...state, drag: followed }, dragged, effects: [] };
  const changes = getMoveChanges(dragged, true, context);
  const expanded = remember(drag.expanded, changes.expansion, items, nodes);
  return {
    state: { ...state, drag: { ...followed, moved, expanded } },
    dragged,
    effects: [changesEffect(changes, true), ...eventEffects('', nodeId, dragged, sample, context)],
  };
}

/** Follows the pointer. */
function follow(state: Active, dragged: DraggedNodes, sample: PointerSample, context: Context): Frame {
  const { snapToGrid, snapGrid } = context.options;
  const pointer = toFlow(sample.container, context.viewport);
  // Upstream compares the last pointer with the snapped one: a pointer that lies on the grid holds the
  // nodes until it is nearer to another point of the grid.
  const isHeld = isSamePoint(state.drag.pointer, snapToGrid ? snapPosition(pointer, snapGrid) : pointer);
  return isHeld ? { state, dragged, effects: [] } : moveTo(state, dragged, sample.container, sample, context);
}

/** The dragged nodes with the extent that holds each of them. A generator: mostly the first will do. */
function* boundedNodes(dragged: DraggedNodes, { geometry, options }: Context) {
  const groupBox = getGroupBox(dragged);
  for (const { item, node } of dragged) {
    yield {
      positionAbsolute: item.positionAbsolute,
      dimensions: item.measured,
      extent: getNodeExtent(node, geometry.nodes, getDragItemExtent(item, groupBox, options.nodeExtent)),
    };
  }
}

/** Adds the auto-pan request to a step when the velocity is not the one asked for before. */
function requestAutoPan({ state, dragged, effects }: Frame, context: Context): Step {
  const { autoPanOnNodeDrag, autoPanSpeed } = context.options;
  const { container, autoPan } = state.drag;
  let [x, y] = autoPanOnNodeDrag ? calcAutoPan(container, context.geometry.size, autoPanSpeed) : [0, 0];
  if (x !== 0 || y !== 0) [x, y] = constrainAutoPan([x, y], boundedNodes(dragged, context));
  const velocity = x === 0 && y === 0 ? null : { x, y };
  if (isSamePoint(velocity, autoPan)) return { state, effects };
  return {
    state: { ...state, drag: { ...state.drag, autoPan: velocity } },
    effects: [...effects, { type: 'autoPan', velocity }],
  };
}

/** The changes that put everything back to where it was when the drag began. */
function getRestoringChanges({ items, expanded }: DragProgress, nodes: DragGeometry['nodes']): NodeChange[] {
  const dragged = items
    .filter(({ id }) => nodes.has(id))
    .map(({ id, start }): NodeChange => ({ id, type: 'position', position: start.position, dragging: false }));
  const before = Array.from(expanded.before.values()).filter(({ id }) => nodes.has(id));
  return [...dragged, ...invert(expanded.changes.values(), before)];
}

/**
 * The drag session, for a pressed node and for the nodes-selection box.
 *
 * - `start` declines another button than the first, a part marked as not dragging, and a node that is
 *   unknown or cannot be dragged. Samples of another pointer change nothing.
 * - Call `tick` whenever the viewport moved, also when something other than auto-pan moved it: the
 *   nodes go back under the pointer. It reads the viewport from the context.
 * - `cancel` restores every start position and what growing parents changed. The drag also ends when
 *   the pressed node or all dragged nodes are gone. Neither yields a stop event, as upstream.
 * - Selecting the pressed node, or clearing the selection, is not part of it.
 *
 * @example
 * ```ts
 * const started = dragSession.start({ nodeId: 'a', sample }, context);
 * if (started) {
 *   const moved = dragSession.move(started.state, nextSample, context);
 *   const { effects } = dragSession.end(moved.state, lastSample, context);
 * }
 * ```
 */
export const dragSession: SessionProtocol<DragInput, DragState, DragGeometry, DragOptions, DragEffect, PointerSample> =
  {
    start: ({ nodeId, sample }, context) => {
      if (sample.button !== 0 || sample.target.noDrag || !canDrag(nodeId, context)) return null;
      const pending: DragState = { status: 'pending', nodeId, press: sample, drag: null };
      if (context.options.nodeDragThreshold !== 0) return rest(pending);
      const begun = begin(pending, sample, context);
      return begun && { state: begun.state, effects: begun.effects };
    },

    move: (state, sample, context) => {
      if (sample.pointerId !== state.press.pointerId) return rest(state);
      if (state.status === 'active') {
        const dragged = findDragged(state, context);
        return dragged ? requestAutoPan(follow(state, dragged, sample, context), context) : abandon(state, context);
      }
      if (state.status !== 'pending') return rest(state);
      const { client } = state.press;
      const distance = Math.hypot(sample.client.x - client.x, sample.client.y - client.y);
      if (distance <= context.options.nodeDragThreshold) return rest(state);
      const begun = begin(state, sample, context);
      if (!begun) return rest({ ...state, status: 'ended' });
      // Auto-pan begins with the next step, as upstream.
      const followed = follow(begun.state, begun.dragged, sample, context);
      return { state: followed.state, effects: [...begun.effects, ...followed.effects] };
    },

    end: (state, sample, context) => {
      if (sample.pointerId !== state.press.pointerId) return rest(state);
      if (state.status !== 'active') {
        return rest(state.status === 'pending' ? { ...state, status: 'ended' } : state);
      }
      // Where the pointer went up does not count, as upstream.
      const dragged = findDragged(state, context);
      if (!dragged) return abandon(state, context);
      const changes = state.drag.moved ? [changesEffect(getMoveChanges(dragged, false, context), false)] : [];
      return finish(state, 'ended', [...changes, ...eventEffects('Stop', state.nodeId, dragged, sample, context)]);
    },

    cancel: (state, { geometry }) => {
      if (state.status !== 'active') {
        return rest(state.status === 'pending' ? { ...state, status: 'cancelled' } : state);
      }
      const nodeChanges = state.drag.moved ? getRestoringChanges(state.drag, geometry.nodes) : [];
      const effects: DragEffect[] =
        nodeChanges.length > 0 ? [{ type: 'changes', nodeChanges, edgeChanges: [], live: false }] : [];
      return finish(state, 'cancelled', effects);
    },

    tick: (state, _tick, context) => {
      if (state.status !== 'active') return rest(state);
      const dragged = findDragged(state, context);
      if (!dragged) return abandon(state, context);
      const { container, pointer } = state.drag;
      const isStill = isSamePoint(toFlow(container, context.viewport), pointer);
      return requestAutoPan(
        isStill ? { state, dragged, effects: [] } : moveTo(state, dragged, container, null, context),
        context,
      );
    },
  };
