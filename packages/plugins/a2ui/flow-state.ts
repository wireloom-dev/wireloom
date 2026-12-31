import {
  lookSchemasOf,
  type Dimensions,
  type Edge,
  type Node,
  type NodeHandle,
  type Position,
  type XYPosition,
} from '@wireloom/kernel';
import type { AgentEdge, AgentGraph, AgentNode } from './agent-graph';
import type { FlowDirection } from './layered-layout';
import { compact, isSame, type Loose } from './plain';

/*
 * From one state of the agent's diagram to the next. What the agent has not changed keeps its object, so the flow
 * does nothing for it, and what the user has done to it stays.
 */

/** The type of a node that shows a component of the surface. No name an agent sends can be it. */
export const slotType = 'wl-a2ui-slot';

/** What a flow shows. */
export interface FlowState {
  readonly graph: AgentGraph;
  readonly direction: FlowDirection;
  /** Where each node goes: where the user, the agent or the layout has put it. */
  readonly places: ReadonlyMap<string, XYPosition>;
  /** The nodes the agent has selected, when it says so. */
  readonly selected?: ReadonlySet<string> | undefined;
}

const sides: Readonly<Record<FlowDirection, readonly [source: Position, target: Position]>> = {
  TB: ['bottom', 'top'],
  LR: ['right', 'left'],
  BT: ['top', 'bottom'],
  RL: ['left', 'right'],
};

/** The size of a node before the browser has measured it, near enough for the first picture. */
export function guessSize({ label = '', slot, width, height }: AgentNode): Dimensions {
  const wide = width ?? (slot ? 220 : 150);
  // The default node: 12 px text, 10 px padding and a border.
  const lines = Math.ceil(Math.max(1, label.length) / Math.max(1, Math.floor((wide - 22) / 6.5)));
  return { width: wide, height: height ?? (slot ? 120 : 22 + 15 * lines) };
}

/** Where the handles of the default node are, so that the server draws the edges. */
function handlesOf({ width, height }: Dimensions, source: Position, target: Position): NodeHandle[] {
  const size = 6;
  const at = (type: 'source' | 'target', position: Position): NodeHandle => ({
    type,
    position,
    x: (position === 'left' ? 0 : position === 'right' ? width : width / 2) - size / 2,
    y: (position === 'top' ? 0 : position === 'bottom' ? height : height / 2) - size / 2,
    width: size,
    height: size,
  });
  return [at('source', source), at('target', target)];
}

/** Every field of the looks, so that one the agent has taken away goes. */
const looksIn = (kind: 'node' | 'edge', element: object): object =>
  Object.fromEntries(
    Object.keys(lookSchemasOf('full')[kind]).map((name) => [name, Reflect.get(element, name) as unknown]),
  );

/** An object with new fields. A field that is `undefined` goes. */
const change = <Value extends object>(current: Value | undefined, fields: Loose<Value>): Value =>
  compact<Value>({ ...current, ...fields });

function toNode(node: AgentNode, direction: FlowDirection, position: XYPosition, current: Node | undefined): Node {
  const { id, label, slot, width, height } = node;
  const { sourcePosition = sides[direction][0], targetPosition = sides[direction][1] } = node;
  // How large a node of the application is, the application knows.
  const size = node.type && !slot ? undefined : guessSize(node);
  return change<Node>(current, {
    ...looksIn('node', node),
    id,
    type: slot ? slotType : node.type,
    position,
    data: { ...node.data, ...(label !== undefined && { label }), ...(slot !== undefined && { slot }) },
    width,
    height,
    initialWidth: size?.width,
    initialHeight: size?.height,
    handles: node.handles ?? (size && handlesOf(size, sourcePosition, targetPosition)),
    sourcePosition,
    targetPosition,
    ariaLabel: slot ? label : undefined,
  });
}

/** What was there before, with the state it came from. */
export interface Before<Element> {
  readonly state: FlowState;
  readonly elements: readonly Element[];
}

/** The same array when nothing in it is new. */
const settled = <Element>(next: readonly Element[], before: readonly Element[] | undefined): readonly Element[] =>
  before?.length === next.length && next.every((element, index) => element === before[index]) ? before : next;

const start: XYPosition = { x: 0, y: 0 };

/**
 * The nodes of the flow for a state.
 *
 * @param state - what the flow should show
 * @param before - the nodes now, and the state they were made for
 */
export function nextNodes(state: FlowState, before?: Before<Node>): readonly Node[] {
  const { graph, direction, places, selected } = state;
  const current = new Map(before?.elements.map((node) => [node.id, node]));
  const was = before?.state;
  const isTurned = direction !== was?.direction;
  const isReselected = selected !== undefined && !isSameSet(selected, was?.selected);
  const next = [...graph.nodes.values()].map((agentNode) => {
    const { id } = agentNode;
    const place = places.get(id) ?? start;
    const known = current.get(id);
    // Where the user drags it at the moment, unless it has got another place.
    const position = known && isSame(place, was?.places.get(id)) ? known.position : place;
    let node = known;
    if (!node || isTurned || agentNode !== was.graph.nodes.get(id))
      node = toNode(agentNode, direction, position, known);
    else if (!isSame(position, node.position)) node = { ...node, position };
    const isSelected = selected?.has(id) ?? false;
    if ((isReselected || !known) && isSelected !== (node.selected ?? false)) node = { ...node, selected: isSelected };
    return node;
  });
  return settled(next, before?.elements);
}

const toEdge = ({ markerEnd, ...edge }: AgentEdge, current: Edge | undefined): Edge =>
  change<Edge>(current, {
    type: undefined,
    sourceHandle: undefined,
    targetHandle: undefined,
    label: undefined,
    animated: undefined,
    ...looksIn('edge', edge),
    ...edge,
    markerEnd: markerEnd === null ? undefined : (markerEnd ?? { type: 'arrowclosed' }),
  });

/**
 * The edges of the flow for a state. An edge the user has made stays until the agent says something new about the
 * edges: they are the agent's, and it was told.
 *
 * @param state - what the flow should show
 * @param before - the edges now, and the state they were made for
 */
export function nextEdges({ graph }: FlowState, before?: Before<Edge>): readonly Edge[] {
  const { nodes, edges } = graph;
  const known = before?.state.graph.edges;
  const current = new Map(before?.elements.map((edge) => [edge.id, edge]));
  const next = [...edges.values()].map((edge) => {
    const now = current.get(edge.id);
    return now && known?.get(edge.id) === edge ? now : toEdge(edge, now);
  });
  const isUnchanged = known?.size === edges.size && [...edges].every(([id, edge]) => known.get(id) === edge);
  if (isUnchanged) {
    next.push(
      ...[...current.values()].filter(
        ({ id, source, target }) => !edges.has(id) && nodes.has(source) && nodes.has(target),
      ),
    );
  }
  return settled(next, before?.elements);
}

/** Whether two sets have the same in them. */
export const isSameSet = (a: ReadonlySet<string>, b: ReadonlySet<string> | undefined): boolean =>
  a.size === b?.size && [...a].every((each) => b.has(each));
