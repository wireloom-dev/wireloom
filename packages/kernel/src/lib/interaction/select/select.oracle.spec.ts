/*
 * Selecting against upstream. The rules are in React components and in the store of React Flow, so the
 * oracle does not have them as functions: `upstreamMarquee`, `upstreamClick` and `upstreamDragStart`
 * restate them, on the upstream functions they call. Everything is compared exactly. The order of the
 * changes is not: upstream lists them in the order of the nodes, this library the deselected ones first.
 */
import { arbitraries, changes, differential, drag, geometry, graph as upstream } from '@wireloom/oracle';
import * as fc from 'fast-check';
import { describe } from 'vitest';

import { updateConnectionLookup } from '../../graph/index.js';
import {
  SelectionMode,
  type EdgeBase,
  type InternalNode,
  type NodeBase,
  type NodeConnection,
  type PointerSample,
  type SelectionChange,
  type Viewport,
  type XYPosition,
} from '../../model/index.js';
import { getNodeEntry, GridIndex, LinearIndex } from '../../spatial/index.js';
import type { SessionContext } from '../session/index.js';
import {
  getSelectionBounds,
  selectOnClick,
  selectOnDragStart,
  selectSession,
  type ClickTarget,
  type SelectedIds,
  type SelectEffect,
  type SelectGeometry,
  type SelectionChanges,
  type SelectOptions,
} from './index.js';

type Lookup = Parameters<typeof upstream.getNodesInside>[0];
type ConnectionLookup = Parameters<typeof upstream.updateConnectionLookup>[0];
type EdgeLookup = Parameters<typeof upstream.updateConnectionLookup>[1];

const options = { runs: 500 };
const size = { width: 600, height: 400 };

// Nodes on a coarse grid, so that sides meet, nodes overlap and a rectangle often contains one exactly.
const step = (from: number, to: number): fc.Arbitrary<number> => fc.integer({ min: from, max: to }).map((n) => n * 10);
const seldom = fc.nat({ max: 7 }).map((n) => n === 0);
const maybe = fc.constantFrom(undefined, undefined, undefined, true, false);
const ids = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5'];

const nodeWith = (id: string): fc.Arbitrary<InternalNode> =>
  fc
    .record({
      position: fc.record({ x: step(-10, 60), y: step(-10, 40) }),
      width: fc.constantFrom(0, 20, 50, 100),
      height: fc.constantFrom(20, 40),
      selected: maybe,
      selectable: maybe,
      hidden: seldom,
      dragging: seldom,
      unmeasured: seldom,
    })
    .map(({ position, width, height, selected, selectable, hidden, dragging, unmeasured }): InternalNode => {
      const flags = { ...(selected !== undefined && { selected }), ...(selectable !== undefined && { selectable }) };
      const node = { id, position, data: {}, hidden, dragging, ...flags };
      const handleBounds = unmeasured ? {} : { handleBounds: { source: [], target: [] } };
      return {
        ...node,
        measured: { width, height },
        internals: { positionAbsolute: position, z: 0, userNode: node, isParent: false, ...handleBounds },
      };
    });

const flow = fc.record({
  nodes: fc.tuple(...ids.map(nodeWith)),
  edges: fc
    .tuple(arbitraries.edges(ids, { maxLength: 8 }), fc.array(maybe, { minLength: 8, maxLength: 8 }))
    .map(([edges, selectable]) =>
      edges.map((edge, index): EdgeBase => {
        const own = selectable[index];
        return { ...edge, ...(own !== undefined && { selectable: own }) };
      }),
    ),
});
type Flow = { nodes: InternalNode[]; edges: EdgeBase[] };

const byId = (list: readonly SelectionChange[]): SelectionChange[] =>
  [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const sorted = ({ nodeChanges, edgeChanges }: SelectionChanges): unknown => ({
  nodeChanges: byId(nodeChanges),
  edgeChanges: byId(edgeChanges),
});

const selectedIn = (list: readonly { id: string; selected?: boolean }[]): string[] =>
  list.filter(({ selected }) => selected).map(({ id }) => id);

/** The nodes and edges of an application that applies every change at once. */
function application({ nodes, edges }: Flow) {
  const nodeLookup = new Map(nodes.map((node) => [node.id, { ...node }]));
  const edgeLookup = new Map(edges.map((edge) => [edge.id, { ...edge }]));
  return {
    nodeLookup,
    edgeLookup,
    selected: (): SelectedIds => ({
      nodeIds: selectedIn([...nodeLookup.values()]),
      edgeIds: selectedIn([...edgeLookup.values()]),
    }),
    apply: ({ nodeChanges, edgeChanges }: SelectionChanges): void => {
      for (const { id, selected } of nodeChanges) Object.assign(nodeLookup.get(id) ?? {}, { selected });
      for (const { id, selected } of edgeChanges) Object.assign(edgeLookup.get(id) ?? {}, { selected });
    },
  };
}
type Application = ReturnType<typeof application>;

type Scenario = {
  flow: Flow;
  viewport: Viewport;
  press: XYPosition;
  /** Where the pointer goes, or how the viewport moves under it. */
  steps: ({ to: XYPosition } | { pan: XYPosition })[];
  threshold: number;
  selectionKey: boolean;
  edgesSelectable: boolean | undefined;
  autoPan: boolean;
  linear: boolean;
};
const inPane = fc.record({ x: step(-2, 62), y: step(-2, 42) });
const scenario: fc.Arbitrary<Scenario> = fc.record({
  flow,
  viewport: fc.record({ x: step(-5, 5), y: step(-5, 5), zoom: fc.constantFrom(0.5, 1, 1.7, 2) }),
  press: inPane,
  steps: fc.array(
    fc.oneof(
      { weight: 4, arbitrary: fc.record({ to: inPane }) },
      { weight: 1, arbitrary: fc.record({ pan: fc.record({ x: step(-4, 4), y: step(-4, 4) }) }) },
    ),
    { minLength: 1, maxLength: 8 },
  ),
  threshold: fc.constantFrom(0, 1, 50),
  selectionKey: fc.boolean(),
  edgesSelectable: maybe,
  autoPan: fc.boolean(),
  linear: fc.boolean(),
});

type Frame = { rect: unknown; velocity: XYPosition; changes: unknown[]; selected: SelectedIds } | null;

/** The handlers of the pane, from the press on, and what they leave after every step. */
function upstreamMarquee(input: Scenario, mode: SelectionMode): Frame[] {
  const app = application(input.flow);
  const nodeLookup = app.nodeLookup as unknown as Lookup;
  const edgeLookup = app.edgeLookup as unknown as EdgeLookup;
  const connectionLookup: ConnectionLookup = new Map();
  upstream.updateConnectionLookup(connectionLookup, new Map(), input.flow.edges);
  let transform: [number, number, number] = [input.viewport.x, input.viewport.y, input.viewport.zoom];
  const start = geometry.pointToRendererPoint(input.press, transform);
  let selectedNodeIds = new Set<string>();
  let selectedEdgeIds = new Set<string>();
  let inProgress = false;
  let position: XYPosition = { x: 0, y: 0 };

  const commit = (mouse: XYPosition, emitted: unknown[]): Frame => {
    const screenStart = geometry.rendererPointToPoint(start, transform);
    const rect = {
      startX: start.x,
      startY: start.y,
      x: mouse.x < screenStart.x ? mouse.x : screenStart.x,
      y: mouse.y < screenStart.y ? mouse.y : screenStart.y,
      width: Math.abs(mouse.x - screenStart.x),
      height: Math.abs(mouse.y - screenStart.y),
    };
    const previousNodeIds = selectedNodeIds;
    const previousEdgeIds = selectedEdgeIds;
    selectedNodeIds = new Set(
      upstream.getNodesInside(nodeLookup, rect, transform, mode === SelectionMode.Partial, true).map(({ id }) => id),
    );
    selectedEdgeIds = new Set();
    for (const nodeId of selectedNodeIds) {
      for (const { edgeId } of connectionLookup.get(nodeId)?.values() ?? []) {
        const edge = app.edgeLookup.get(edgeId);
        if (edge && (edge.selectable ?? input.edgesSelectable ?? true)) selectedEdgeIds.add(edgeId);
      }
    }
    const nodeChanges = upstream.areSetsEqual(previousNodeIds, selectedNodeIds)
      ? []
      : changes.getSelectionChanges(nodeLookup, selectedNodeIds);
    const edgeChanges = upstream.areSetsEqual(previousEdgeIds, selectedEdgeIds)
      ? []
      : changes.getSelectionChanges(edgeLookup, selectedEdgeIds);
    if (nodeChanges.length > 0 || edgeChanges.length > 0) emitted.push(sorted({ nodeChanges, edgeChanges }));
    app.apply({ nodeChanges, edgeChanges });
    const [x = 0, y = 0] = input.autoPan ? drag.calcAutoPan(position, size, 15) : [];
    return { rect, velocity: { x, y }, changes: emitted, selected: app.selected() };
  };

  return input.steps.map((change) => {
    if ('pan' in change) {
      transform = [transform[0] + change.pan.x, transform[1] + change.pan.y, transform[2]];
      return inProgress ? commit(position, []) : null;
    }
    position = change.to;
    const emitted: unknown[] = [];
    if (!inProgress) {
      const screenStart = geometry.rendererPointToPoint(start, transform);
      const distance = Math.hypot(position.x - screenStart.x, position.y - screenStart.y);
      if (distance <= (input.selectionKey ? 0 : input.threshold)) return null;
      const reset = {
        nodeChanges: changes.getDeselectionChanges(nodeLookup, null),
        edgeChanges: changes.getDeselectionChanges(edgeLookup, null),
      };
      if (reset.nodeChanges.length > 0 || reset.edgeChanges.length > 0) emitted.push(sorted(reset));
      app.apply(reset);
      emitted.push('selectionStart');
    }
    inProgress = true;
    return commit(position, emitted);
  });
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

function ourMarquee(input: Scenario, selectionMode: SelectionMode): Frame[] {
  const app = application(input.flow);
  const connections = new Map<string, ReadonlyMap<string, NodeConnection>>();
  updateConnectionLookup(connections, input.flow.edges);
  let viewport = input.viewport;
  const contextNow = (): SessionContext<SelectGeometry, SelectOptions> => {
    const nodes = input.linear ? new LinearIndex<InternalNode>() : new GridIndex<InternalNode>();
    nodes.load([...app.nodeLookup.values()].map(getNodeEntry));
    return {
      geometry: {
        nodes,
        connections: (nodeId) => connections.get(nodeId)?.values() ?? [],
        edge: (edgeId) => {
          const edge = app.edgeLookup.get(edgeId);
          return edge && { ...(input.edgesSelectable !== undefined && { selectable: input.edgesSelectable }), ...edge };
        },
        selected: app.selected(),
        size,
      },
      options: {
        elementsSelectable: true,
        selectionMode,
        paneDragThreshold: input.threshold,
        selectionKeyPressed: input.selectionKey,
        autoPanOnSelection: input.autoPan,
        autoPanSpeed: 15,
      },
      viewport,
    };
  };
  const describeEffects = (effects: readonly SelectEffect[]): unknown[] =>
    effects.flatMap((effect) => {
      if (effect.type === 'autoPan') return [];
      if (effect.type === 'event') return [effect.name];
      const applied = effect as SelectionChanges;
      app.apply(applied);
      return [sorted(applied)];
    });

  let state = selectSession.start({ sample: sampleAt(input.press) }, contextNow())?.state;
  return input.steps.map((change) => {
    if (!state) throw new Error('declined');
    if ('pan' in change) viewport = { ...viewport, x: viewport.x + change.pan.x, y: viewport.y + change.pan.y };
    const next =
      'pan' in change
        ? selectSession.tick(state, { time: 0, viewportDelta: change.pan }, contextNow())
        : selectSession.move(state, sampleAt(change.to), contextNow());
    state = next.state;
    const described = describeEffects(next.effects);
    if (!state.marquee) return null;
    const { rect, autoPan } = state.marquee;
    return { rect, velocity: autoPan ?? { x: 0, y: 0 }, changes: described, selected: app.selected() };
  });
}

describe.each([SelectionMode.Full, SelectionMode.Partial])('the marquee in %s mode against upstream', (mode) => {
  differential(
    `select.${mode}.marquee`,
    scenario,
    (input) => ourMarquee(input, mode),
    (input) => upstreamMarquee(input, mode),
    options,
  );
});

type Pressed = {
  flow: Flow;
  kind: ClickTarget['kind'];
  pick: number;
  nodesDraggable: boolean;
  draggable: boolean | undefined;
  elementsSelectable: boolean;
  multiSelectionActive: boolean;
  selectNodesOnDrag: boolean;
  nodeDragThreshold: number;
};
const pressed: fc.Arbitrary<Pressed> = fc.record({
  flow,
  kind: fc.constantFrom<ClickTarget['kind'][]>('pane', 'node', 'edge'),
  pick: fc.nat({ max: 5 }),
  nodesDraggable: fc.boolean(),
  draggable: maybe,
  elementsSelectable: fc.boolean(),
  multiSelectionActive: fc.boolean(),
  selectNodesOnDrag: fc.boolean(),
  nodeDragThreshold: fc.constantFrom(0, 1),
});
const nodeOf = ({ flow: { nodes }, pick, draggable }: Pressed): NodeBase => {
  const node = nodes[pick];
  if (!node) throw new Error('there is a node for every pick');
  return { ...node, ...(draggable !== undefined && { draggable }) };
};
const edgeOf = ({ flow: { edges }, pick }: Pressed): EdgeBase | undefined => edges[pick % Math.max(edges.length, 1)];

/** The functions of the store, on an application that starts as the input says. Returns what is selected after. */
function store(app: Application, { multiSelectionActive, elementsSelectable }: Pressed) {
  const nodeLookup = app.nodeLookup as unknown as Lookup;
  const edgeLookup = app.edgeLookup as unknown as EdgeLookup;
  const unselectAll = (): void => {
    app.apply({
      nodeChanges: changes.getDeselectionChanges(nodeLookup, null),
      edgeChanges: changes.getDeselectionChanges(edgeLookup, null),
    });
  };
  return {
    unselectAll,
    resetSelectedElements: (): void => {
      if (elementsSelectable) unselectAll();
    },
    handleNodeClick: (id: string): void => {
      const nodeChanges = [changes.selectionChange(id, !app.nodeLookup.get(id)?.selected)];
      if (multiSelectionActive) app.apply({ nodeChanges, edgeChanges: [] });
      else if (!app.nodeLookup.get(id)?.selected) {
        app.apply({
          nodeChanges: changes.getSelectionChanges(nodeLookup, new Set([id])),
          edgeChanges: changes.getSelectionChanges(edgeLookup),
        });
      }
    },
    handleEdgeClick: (id: string): void => {
      const edgeChanges = [changes.selectionChange(id, !app.edgeLookup.get(id)?.selected)];
      if (multiSelectionActive) app.apply({ nodeChanges: [], edgeChanges });
      else {
        app.apply({
          nodeChanges: changes.getSelectionChanges(nodeLookup),
          edgeChanges: changes.getSelectionChanges(edgeLookup, new Set([id])),
        });
      }
    },
  };
}

/** `isSelectable` and `isDraggable` of the node and edge wrappers. */
const isAllowed = (own: boolean | undefined, ofFlow: boolean): boolean =>
  own === true || (ofFlow && typeof own === 'undefined');

describe('clicks and drags against upstream', () => {
  differential(
    'select.click',
    pressed,
    (input) => {
      const app = application(input.flow);
      const edge = edgeOf(input);
      const target: ClickTarget =
        input.kind === 'node'
          ? { kind: 'node', node: nodeOf(input) }
          : input.kind === 'edge' && edge
            ? { kind: 'edge', edge }
            : { kind: 'pane' };
      app.apply(selectOnClick(app.selected(), target, input));
      return app.selected();
    },
    (input) => {
      const app = application(input.flow);
      const { resetSelectedElements, handleNodeClick, handleEdgeClick } = store(app, input);
      const edge = edgeOf(input);
      if (input.kind === 'node') {
        const node = nodeOf(input);
        const isDraggable = isAllowed(node.draggable, input.nodesDraggable);
        const isClickSelecting = !input.selectNodesOnDrag || !isDraggable || input.nodeDragThreshold > 0;
        if (isAllowed(node.selectable, input.elementsSelectable) && isClickSelecting) handleNodeClick(node.id);
      } else if (input.kind === 'edge' && edge) {
        if (isAllowed(edge.selectable, input.elementsSelectable)) handleEdgeClick(edge.id);
      } else resetSelectedElements();
      return app.selected();
    },
    options,
  );

  differential(
    'select.dragStart',
    pressed,
    (input) => {
      const app = application(input.flow);
      app.apply(selectOnDragStart(app.selected(), nodeOf(input), input));
      return app.selected();
    },
    (input) => {
      const app = application(input.flow);
      const { unselectAll, handleNodeClick } = store(app, input);
      const node = nodeOf(input);
      const isSelectable = isAllowed(node.selectable, input.elementsSelectable);
      if ((!input.selectNodesOnDrag || !isSelectable) && !input.multiSelectionActive && !node.selected) unselectAll();
      if (isSelectable && input.selectNodesOnDrag) handleNodeClick(node.id);
      return app.selected();
    },
    options,
  );

  differential(
    'select.getSelectionBounds',
    flow,
    ({ nodes }) => getSelectionBounds(nodes),
    ({ nodes }) =>
      upstream.getInternalNodesBounds(new Map(nodes.map((node) => [node.id, node])) as unknown as Lookup, {
        filter: (node) => !!node.selected,
      }),
    options,
  );
});
