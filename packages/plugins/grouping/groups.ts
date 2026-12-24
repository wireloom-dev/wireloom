import {
  getAncestorIds,
  getUnionOfRects,
  rectContainsPoint,
  type CoordinateExtent,
  type Dimensions,
  type Node,
  type NodeGeometry,
  type Rect,
} from '@wireloom/kernel';
import type { CollapseOptions } from './flow-grouping';
import { keep, parentsFirst, type Graph } from './graph';
import { nodeMark, patched, withNodeMark, type NodeMark } from './marks';
import { Placement, untied, type PlacementOptions } from './placement';
import { settle } from './settle';

/** A distance below this comes from the arithmetic and not from anybody who has moved a node. */
const NOTHING = 1e-6;

const byIdOf = ({ nodes }: Graph): ReadonlyMap<string, Node> => new Map(nodes.map((node) => [node.id, node]));

const mapNodes = (graph: Graph, change: (node: Node) => Node): Graph => ({ ...graph, nodes: graph.nodes.map(change) });

/** What the options of the directive say about a new group. */
export interface GroupShape {
  readonly id: string;
  readonly type: string;
  readonly data: Readonly<Record<string, unknown>>;
  /** The space between the border and the nodes. */
  readonly padding: number;
}

/** The topmost of some nodes, without what nobody sees, in the order of the graph. */
export function membersOf(graph: Graph, ids: Iterable<string>): Node[] {
  const wanted = new Set(ids);
  const byId = byIdOf(graph);
  return graph.nodes.filter(
    ({ id, hidden }) => wanted.has(id) && !hidden && !getAncestorIds(id, byId).some((ancestor) => wanted.has(ancestor)),
  );
}

/** Puts a group around nodes, in the innermost parent that has all of them. */
export function createGroup(
  graph: Graph,
  members: readonly Node[],
  shape: GroupShape,
  options: PlacementOptions,
): Graph {
  const byId = byIdOf(graph);
  const [parents = [], ...others] = members.map(({ id }) => getAncestorIds(id, byId));
  const parentId = parents.find((id) => others.every((ancestors) => ancestors.includes(id)));
  const area = areaOf(new Placement(graph.nodes, options), members, shape.padding, options.nodeExtent);
  const { width, height } = area;
  const [originX, originY] = options.nodeOrigin;
  const group: Node = {
    id: shape.id,
    type: shape.type,
    position: { x: area.x + width * originX, y: area.y + height * originY },
    width,
    height,
    data: { ...shape.data },
  };
  const isMember = new Set(members.map(({ id }) => id));
  const index = graph.nodes.findIndex(({ id }) => isMember.has(id));
  // In front of its first child, as the order of the nodes wants it.
  const nodes = [...graph.nodes.slice(0, index), group, ...graph.nodes.slice(index)];
  const placement = new Placement(nodes, options);
  return {
    ...graph,
    nodes: parentsFirst(
      nodes.map((node) => {
        if (node === group) return parentId === undefined ? node : placement.reparent(node, parentId);
        return isMember.has(node.id) ? placement.reparent(node, group.id) : node;
      }),
    ),
  };
}

/** The area of a new group in whole units, not past the extent of the flow, which would push the group and its nodes. */
function areaOf(placement: Placement, members: readonly Node[], padding: number, extent: CoordinateExtent): Rect {
  const rects = members.flatMap(({ id }) => {
    const geometry = placement.geometry(id);
    return geometry ? [rectOf(geometry)] : [];
  });
  const around = getUnionOfRects(rects) ?? { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.max(Math.floor(around.x - padding), extent[0][0]);
  const y = Math.max(Math.floor(around.y - padding), extent[0][1]);
  const right = Math.min(Math.ceil(around.x + around.width + padding), extent[1][0]);
  const bottom = Math.min(Math.ceil(around.y + around.height + padding), extent[1][1]);
  return { x, y, width: right - x, height: bottom - y };
}

/** Removes a group with its own edges and gives its children to its parent. */
export function dissolveGroup(graph: Graph, id: string, options: PlacementOptions): Graph {
  const open = expandNode(graph, id, options) ?? graph;
  const group = byIdOf(open).get(id);
  if (!group) return graph;
  const placement = new Placement(open.nodes, options);
  return {
    nodes: open.nodes
      .filter((node) => node !== group)
      // What tied a child to its parent has meant this group.
      .map((node) => (node.parentId === id ? untied(placement.reparent(node, group.parentId)) : node)),
    edges: open.edges.filter(({ source, target }) => source !== id && target !== id),
  };
}

/** How a collapsed group looks. */
export interface CollapsedLook {
  readonly size: Readonly<Dimensions> | null;
  /** The type that takes the place of the built-in `group`, which shows nothing and has no handles. */
  readonly type: string | null;
}

/** Collapses a visible node. Nothing when it is collapsed or has nothing to hide. */
export function collapseNode(
  graph: Graph,
  id: string,
  by: CollapseOptions['by'],
  look: CollapsedLook,
  options: PlacementOptions,
): Graph | undefined {
  const node = byIdOf(graph).get(id);
  if (!node || node.hidden || nodeMark(node)?.collapsed) return undefined;
  if (by !== 'edges' && graph.nodes.some(({ parentId }) => parentId === id)) {
    return settle(mapNodes(graph, (each) => (each === node ? shrink(node, look) : each)));
  }
  const inside = by === 'children' ? new Set<string>() : followers(graph, id);
  if (inside.size === 0) return undefined;
  const placement = new Placement(graph.nodes, options);
  const from = placement.geometry(id)?.positionAbsolute ?? { x: 0, y: 0 };
  return settle(
    mapNodes(graph, (each) => {
      if (each === node) return withNodeMark(node, { id, collapsed: 'edges' });
      if (!inside.has(each.id)) return each;
      const { x, y } = placement.geometry(each.id)?.positionAbsolute ?? from;
      const mark: NodeMark = { ...nodeMark(each), id: each.id, in: id, offset: { x: x - from.x, y: y - from.y } };
      return withNodeMark(each, mark);
    }),
  );
}

/** A group as it is while it is collapsed. */
function shrink(node: Node, { size, type }: CollapsedLook): Node {
  const { width, height, measured } = node;
  const isPlain = type !== null && node.type === 'group';
  const open = {
    ...(isPlain && { type: 'group' }),
    ...(size && {
      size: {
        ...(width !== undefined && { width }),
        ...(height !== undefined && { height }),
        ...(measured && { measured }),
      },
    }),
  };
  return withNodeMark(
    { ...node, ...(isPlain && { type }), ...(size && { ...size, measured: { ...size } }) },
    { id: node.id, collapsed: 'children', open },
  );
}

/** Expands a visible node. Nothing when it is not collapsed. */
export function expandNode(graph: Graph, id: string, options: PlacementOptions): Graph | undefined {
  const node = byIdOf(graph).get(id);
  const mark = node && nodeMark(node);
  if (!node || !mark?.collapsed || node.hidden) return undefined;
  const { type, size } = mark.open ?? {};
  const opened = withNodeMark(
    patched(node, {
      ...(type !== undefined && { type }),
      ...(size && { width: size.width, height: size.height, measured: size.measured }),
    }),
    undefined,
  );
  const follow = mark.collapsed === 'edges' ? followersBack(graph, id, options) : (each: Node) => each;
  return settle(mapNodes(graph, (each) => (each === node ? opened : follow(each))));
}

/** Puts what has followed a node to where it was as seen from it, for when somebody has moved the node since. */
function followersBack(graph: Graph, id: string, options: PlacementOptions): (node: Node) => Node {
  const byId = byIdOf(graph);
  const placement = new Placement(graph.nodes, options);
  const from = placement.geometry(id)?.positionAbsolute;
  const isInside = (nodeId: string): boolean => {
    const node = byId.get(nodeId);
    return node !== undefined && nodeMark(node)?.in === id;
  };
  return (node) => {
    const offset = nodeMark(node)?.offset;
    const at = placement.geometry(node.id)?.positionAbsolute;
    // A child of one that moves comes along.
    if (!offset || !from || !at || !isInside(node.id) || getAncestorIds(node.id, byId).some(isInside)) return node;
    const [x, y] = [from.x + offset.x - at.x, from.y + offset.y - at.y];
    if (!(Math.hypot(x, y) > NOTHING)) return node;
    return { ...node, position: { x: node.position.x + x, y: node.position.y + y } };
  };
}

/** The visible nodes that can be reached from a node along the edges, with their children. Not what the node is in. */
function followers(graph: Graph, id: string): ReadonlySet<string> {
  const byId = byIdOf(graph);
  const next = new Map<string, string[]>();
  const link = (from: string, to: string): void => {
    const targets = next.get(from);
    if (targets) targets.push(to);
    else next.set(from, [to]);
  };
  for (const { source, target } of graph.edges) link(source, target);
  // What a node hides goes with it, but not what is in the first one.
  for (const node of graph.nodes) if (node.parentId !== undefined && node.parentId !== id) link(node.parentId, node.id);

  const outside = new Set([id, ...getAncestorIds(id, byId)]);
  const found = new Set<string>();
  const queue = [id];
  for (const from of queue) {
    for (const to of next.get(from) ?? []) {
      const node = byId.get(to);
      if (!node || node.hidden || outside.has(to) || found.has(to)) continue;
      found.add(to);
      queue.push(to);
    }
  }
  return found;
}

/**
 * Gives nodes that were dropped the group they lie on, and takes them out of the one they have left. The middle of the
 * node decides. The place on the screen stays the same.
 *
 * @param graph - the graph after the drop
 * @param dropped - the ids of the dragged nodes
 * @param isGroup - whether a node takes others in
 */
export function dropNodes(
  graph: Graph,
  dropped: readonly string[],
  isGroup: (node: Node) => boolean,
  options: PlacementOptions,
): Graph {
  const byId = byIdOf(graph);
  const placement = new Placement(graph.nodes, options);
  const moving = new Set(dropped);
  const isMoving = (id: string): boolean =>
    moving.has(id) || getAncestorIds(id, byId).some((ancestor) => moving.has(ancestor));
  const groups = graph.nodes.flatMap((node) => {
    const takesPart = isGroup(node) && !node.hidden && !nodeMark(node)?.collapsed && !isMoving(node.id);
    const geometry = takesPart ? placement.geometry(node.id) : undefined;
    return geometry ? [{ id: node.id, z: geometry.z, rect: rectOf(geometry) }] : [];
  });
  const homeOf = (node: Node): string | undefined => {
    const { parentId } = node;
    const parent = parentId === undefined ? undefined : byId.get(parentId);
    const geometry = placement.geometry(node.id);
    // What must stay in its parent, or makes it grow, belongs to it. So does the part of a node that is no group.
    if (!geometry || (parent && (node.extent === 'parent' || node.expandParent || !isGroup(parent)))) return parentId;
    const { x, y, width, height } = rectOf(geometry);
    const middle = { x: x + width / 2, y: y + height / 2 };
    // The one that is seen: the innermost, or of two that overlap the upper one.
    let home: (typeof groups)[number] | undefined;
    for (const group of groups) {
      const fits = group.id === parentId || (width <= group.rect.width && height <= group.rect.height);
      if (fits && rectContainsPoint(group.rect, middle) && group.z >= (home?.z ?? -Infinity)) home = group;
    }
    return home?.id;
  };
  const homes = new Map(
    dropped.flatMap((id) => {
      const node = byId.get(id);
      return node ? [[id, homeOf(node)] as const] : [];
    }),
  );
  const nodes = graph.nodes.map((node) =>
    !homes.has(node.id) || homes.get(node.id) === node.parentId ? node : placement.reparent(node, homes.get(node.id)),
  );
  const kept = keep(graph.nodes, nodes);
  return kept === graph.nodes ? graph : { ...graph, nodes: parentsFirst(kept) };
}

const rectOf = ({ positionAbsolute, dimensions }: NodeGeometry): Rect => ({ ...positionAbsolute, ...dimensions });
