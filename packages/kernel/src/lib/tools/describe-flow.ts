/* A flow as compact text for a language model (ADR-0026, section 2). */
import { getNodeDimensions } from '../geometry/index.js';
import { resolveNodeGeometry, type NodeGeometryOptions } from '../graph/index.js';
import {
  defaults,
  infiniteExtent,
  type Edge,
  type Node,
  type NodeGeometry,
  type NodeOrigin,
  type Rect,
  type Viewport,
} from '../model/index.js';
import { projectEdge, projectNode, type FlowProjection } from './projection.js';

/** Which nodes {@link describeFlow} describes, and how much text it writes. A node must pass every filter. */
export type DescribeFlowOptions = Readonly<{
  /** Only the nodes with these ids. */
  ids?: readonly string[] | undefined;
  /** Only the nodes of this type. A node without a type has the type `default`. */
  type?: string | undefined;
  /** Only the nodes with this text in their id or label, in upper or lower case. */
  search?: string | undefined;
  /** Only the nodes that touch this rectangle, in absolute flow coordinates. */
  rect?: Rect | undefined;
  /** Only the node with this id and the nodes an edge connects it to. */
  around?: string | undefined;
  /** Where the page before ended, as its last line says. The other options must be the same. */
  cursor?: string | undefined;
  /** The number of nodes on a page: 1 to 200, 20 by default. */
  limit?: number | undefined;
  /** The number of characters on a page: 1,200 to 16,000, which is the default. */
  maxLength?: number | undefined;
  /** What an agent may see. The filters see no more than that either. */
  project?: FlowProjection | undefined;
  /** The origin of a node that has none of its own, `[0, 0]` by default. Used by `rect`. */
  nodeOrigin?: NodeOrigin | undefined;
}>;

/** A node or an edge as far as it may be seen. The fields can be missing or have any type. */
type View = Readonly<Record<string, unknown>>;

const idLength = 128;
const nameLength = 60;

const inRange = (value: number | undefined, min: number, max: number, fallback: number): number =>
  value === undefined || Number.isNaN(value) ? fallback : Math.min(max, Math.max(min, Math.trunc(value)));

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : undefined;

const isView = (value: unknown): value is View => typeof value === 'object' && value !== null;

const labelOf = (node: View): string | undefined => (isView(node['data']) ? textOf(node['data']['label']) : undefined);

/** One character of a quoted text. Control, format and line break characters cannot act or hide. */
function escapeCharacter(character: string): string {
  const json = JSON.stringify(character).slice(1, -1);
  if (json !== character || !/[\p{Cc}\p{Zl}\p{Zp}]|(?![\u200c\u200d])\p{Cf}/u.test(character)) return json;
  let result = '';
  for (let index = 0; index < character.length; index++) {
    result += `\\u${character.charCodeAt(index).toString(16).padStart(4, '0')}`;
  }
  return result;
}

/** A text as a JSON string with at most `length` characters between the quotes. */
function quote(text: string, length: number): string {
  let result = '';
  for (const character of text) {
    const next = escapeCharacter(character);
    if (result.length + next.length > length) return `"${result}…"`;
    result += next;
  }
  return `"${result}"`;
}

/** An id or a name, quoted unless it can be told apart without. `?` stands for one that is not shown. */
function word(value: unknown, length: number): string {
  if (typeof value !== 'string') return '?';
  return value.length <= length && /^[\w.-]+$/.test(value) ? value : quote(value, length);
}

const round = (value: unknown, factor = 1): string =>
  typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value * factor) / factor) : '?';

function describeNode(node: View, type: string | undefined): string {
  const position = isView(node['position']) ? node['position'] : {};
  const parts = [word(node['id'], idLength), word(type, nameLength), `${round(position['x'])},${round(position['y'])}`];
  const { width, height } = getNodeDimensions(node);
  if (width || height) parts.push(`${round(width)}x${round(height)}`);
  const label = labelOf(node);
  if (label !== undefined) parts.push(quote(label, nameLength));
  if (typeof node['parentId'] === 'string') parts.push(`in=${word(node['parentId'], idLength)}`);
  if (node['selected'] === true) parts.push('selected');
  return parts.join(' ');
}

function describeEdge(edge: View): string {
  const end = (node: unknown, handle: unknown): string =>
    word(node, idLength) + (typeof handle === 'string' ? `:${word(handle, nameLength)}` : '');
  const line = `${word(edge['id'], idLength)} ${end(edge['source'], edge['sourceHandle'])}>${end(edge['target'], edge['targetHandle'])}`;
  const label = textOf(edge['label']);
  return label === undefined ? line : `${line} ${quote(label, nameLength)}`;
}

/** Whether a node touches a rectangle. Each absolute position is worked out once. */
function touches(rect: Rect, nodes: readonly View[], nodeOrigin: NodeOrigin): (node: View) => boolean {
  const options: NodeGeometryOptions = {
    nodeOrigin,
    nodeExtent: infiniteExtent,
    elevateNodesOnSelect: false,
    zIndexMode: 'manual',
  };
  const lookup = new Map(nodes.map((node) => [node['id'], node]));
  const known = new Map<View, NodeGeometry>();

  const geometryOf = (node: View): NodeGeometry | undefined => {
    // The node and its ancestors up to the first one that is known; a set, because parents may form a cycle.
    const chain = new Set<View>();
    for (let next: View | undefined = node; next && !known.has(next) && !chain.has(next);) {
      chain.add(next);
      next = lookup.get(next['parentId']);
    }
    for (const member of [...chain].reverse()) {
      if (!isView(member['position'])) continue;
      const parent = lookup.get(member['parentId']);
      known.set(member, resolveNodeGeometry(member as Node, parent && known.get(parent), options));
    }
    return known.get(node);
  };
  return (node) => {
    const bounds = geometryOf(node)?.bounds;
    return (
      bounds !== undefined &&
      bounds.x <= rect.x + rect.width &&
      bounds.x2 >= rect.x &&
      bounds.y <= rect.y + rect.height &&
      bounds.y2 >= rect.y
    );
  };
}

/**
 * `12` starts at the node with the index 12; `12.3` starts at its edge with the index 3, because the page
 * before ended within the edges of that node.
 */
function readCursor(cursor: string): { node: number; edge: number | undefined } | undefined {
  const [, node, edge] = /^(\d{1,9})(?:\.(\d{1,9}))?$/.exec(cursor) ?? [];
  return node === undefined ? undefined : { node: Number(node), edge: edge === undefined ? undefined : Number(edge) };
}

/**
 * Describes a flow as compact text, one element per line: the counts, then a page of nodes in the order of
 * the document, then the edges that start at them. When there is more, the last line gives the cursor of
 * the next page. Following the cursors reaches every node that passes the filters, and every edge that
 * starts at one of them.
 *
 * ```text
 * flow: 3 nodes, 2 edges; viewport 0,0 zoom 1
 * nodes 1-2 of 3, as: id type x,y WxH "label" in=parent selected; x,y starts at the parent
 * a input 0,0 150x40 "Start"
 * b default 200,80 150x40 "Check" in=group selected
 * edges on this page: 2, as: id source:handle>target:handle "label"
 * e1 a>b
 * e2 b:yes>c "ok"
 * more: call again with cursor "2"
 * ```
 *
 * The same document and options always give the same text, never longer than `maxLength`. A text of the
 * diagram is quoted unless it is a plain word, cut at 60 characters (an id at 128), and cannot start a line
 * of its own. It is still text the application does not control: mark a tool that returns it as
 * `untrustedContent`.
 *
 * **Without `project`, everything named above is shown as it is in the document.** With it, a field the
 * projection leaves out is neither shown (`?` stands for a missing id, type or position) nor searched.
 *
 * @param document - the flow; it is not changed
 * @param options - the filters, the page and the projection. An unknown id matches nothing, and a cursor
 *   that is not one is answered with a text that says so
 * @returns the text
 * @throws TypeError when the projection returns something that is not plain data
 */
export function describeFlow(
  document: Readonly<{ nodes: readonly Node[]; edges: readonly Edge[]; viewport?: Viewport | undefined }>,
  options: DescribeFlowOptions = {},
): string {
  const { ids, type, search, rect, around, cursor, project, nodeOrigin = defaults.nodeOrigin } = options;
  const limit = inRange(options.limit, 1, 200, 20);
  const maxLength = inRange(options.maxLength, 1_200, 16_000, 16_000);

  const { viewport } = document;
  const shown = viewport
    ? `; viewport ${round(viewport.x)},${round(viewport.y)} zoom ${round(viewport.zoom, 1000)}`
    : '';
  const summary = `flow: ${String(document.nodes.length)} nodes, ${String(document.edges.length)} edges${shown}`;
  const start = cursor ? readCursor(cursor) : { node: 0, edge: undefined };
  if (!start) return `${summary}\nThe cursor is not valid. Call again without it to start at the first node.`;

  const nodes: readonly View[] = project?.node
    ? document.nodes.map((node) => projectNode(node, project))
    : document.nodes;
  const edges: readonly View[] = project?.edge
    ? document.edges.map((edge) => projectEdge(edge, project))
    : document.edges;

  /** The type of a node, `undefined` when the projection hides it. */
  const typeOf = (node: View, index: number): string | undefined =>
    textOf(node['type']) ?? (document.nodes[index]?.type === undefined ? 'default' : undefined);

  const filters: ((node: View, index: number) => boolean)[] = [];
  if (ids) {
    const wanted = new Set<unknown>(ids);
    filters.push((node) => wanted.has(node['id']));
  }
  if (type !== undefined) filters.push((node, index) => typeOf(node, index) === type);
  if (search !== undefined) {
    const wanted = search.toLowerCase();
    filters.push((node) => [textOf(node['id']), labelOf(node)].some((text) => text?.toLowerCase().includes(wanted)));
  }
  if (around !== undefined) {
    const near = new Set<unknown>([around]);
    for (const { source, target } of edges) {
      if (source === around) near.add(target);
      if (target === around) near.add(source);
    }
    filters.push((node) => near.has(node['id']));
  }
  if (rect) filters.push(touches(rect, nodes, nodeOrigin));

  const matching: { node: View; index: number }[] = [];
  nodes.forEach((node, index) => {
    if (filters.every((passes) => passes(node, index))) matching.push({ node, index });
  });

  const nodesTitle = (first: number, last: number): string =>
    `nodes ${last < first ? 'none' : `${String(first)}-${String(last)}`} of ${String(matching.length)}, as: id type x,y WxH "label" in=parent selected; x,y starts at the parent`;
  const edgesTitle = (count: number): string =>
    `edges on this page: ${String(count)}, as: id source:handle>target:handle "label"`;
  const more = (next: string): string => `more: call again with cursor "${next}"`;

  // What is left for the lines, when every number in the other lines is as long as it can be.
  const most = Math.max(matching.length, 10);
  const frame = [
    summary,
    nodesTitle(most, most),
    edgesTitle(edges.length),
    more(`${String(most)}.${String(edges.length)}`),
  ];
  let room = maxLength - frame.join('\n').length;
  const fits = (line: string): boolean => {
    if (line.length + 1 > room) return false;
    room -= line.length + 1;
    return true;
  };

  // A node whose edges continue here was counted on the page before.
  const end = Math.min(matching.length, start.node + limit + (start.edge === undefined ? 0 : 1));
  const page = matching.slice(start.node, end);
  const edgesBySource = new Map<unknown, View[]>();
  for (const { node } of page) edgesBySource.set(node['id'], []);
  // An edge without a source, or a node without an id, is not shown to belong together.
  edgesBySource.delete(undefined);
  for (const edge of edges) edgesBySource.get(edge['source'])?.push(edge);

  const nodeLines: string[] = [];
  const edgeLines: string[] = [];
  let next: string | undefined;
  for (const [offset, { node, index }] of page.entries()) {
    const position = start.node + offset;
    let edge = offset === 0 ? start.edge : undefined;
    if (edge === undefined) {
      const line = describeNode(node, typeOf(node, index));
      if (!fits(line)) {
        next = String(position);
        break;
      }
      nodeLines.push(line);
      edge = 0;
    }
    // No more lines than can fit, so that a page of a node with very many edges costs no more than another.
    const own = edgesBySource.get(node['id']) ?? [];
    const lines = own.slice(edge, edge + room + 1).map(describeEdge);
    const cut = lines.findIndex((line) => !fits(line));
    edgeLines.push(...(cut < 0 ? lines : lines.slice(0, cut)));
    if (cut >= 0) {
      next = `${String(position)}.${String(edge + cut)}`;
      break;
    }
  }
  if (next === undefined && end < matching.length) next = String(end);

  const first = start.node + (start.edge === undefined ? 1 : 2);
  return [
    summary,
    nodesTitle(first, first + nodeLines.length - 1),
    ...nodeLines,
    edgesTitle(edgeLines.length),
    ...edgeLines,
    ...(next === undefined ? [] : [more(next)]),
  ].join('\n');
}
