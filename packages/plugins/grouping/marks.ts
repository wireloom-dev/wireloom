import type { Edge, Node, XYPosition } from '@wireloom/kernel';

/** The key in `data` under which everything about grouping is kept. */
export const markKey = 'wlGrouping';

/**
 * What grouping has to remember about a node, in its `data`. A node that is neither collapsed nor hidden by a
 * collapsed one has no mark.
 */
export interface NodeMark {
  /** The id the node has. In a copy it is still the id of the original, so the marks of copies can be told apart. */
  readonly id: string;
  /** Whether the node is collapsed, and what it hides: its children, or what follows it along the edges. */
  readonly collapsed?: 'children' | 'edges';
  /** What collapsing has changed on the node itself, as it was before. */
  readonly open?: { readonly type?: string; readonly size?: Pick<Node, 'width' | 'height' | 'measured'> };
  /** The field `hidden` from before the node was hidden, `null` when it had none. Missing when it is not hidden. */
  readonly hidden?: boolean | null;
  /** The node with `collapsed: 'edges'` that hides this one. */
  readonly in?: string;
  /** Where the node was as seen from that one. */
  readonly offset?: XYPosition;
}

/** One end of an edge that is shown at a collapsed node. */
export interface EndMark {
  /** The node it belongs to. */
  readonly id: string;
  /** The handle it belongs to. Missing when the edge named none. */
  readonly handle?: string | null;
  /** The collapsed node it was put on. When the edge ends elsewhere by now, somebody has moved it. */
  readonly shown: string;
}

/** What grouping has to remember about an edge, in its `data`. */
export interface EdgeMark {
  /** The edge had no `data`. */
  readonly bare?: true;
  /** As in {@link NodeMark.hidden}. */
  readonly hidden?: boolean | null;
  readonly source?: EndMark;
  readonly target?: EndMark;
}

export type Side = 'source' | 'target';
type Data = Record<string, unknown>;

const isObject = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether an element carries a mark at all. */
export const isMarked = ({ data }: { readonly data?: unknown }): boolean => isObject(data) && isObject(data[markKey]);

/** The mark of a node. It may come from a file or a clipboard, so one without an id is none. */
export function nodeMark(node: Node): NodeMark | undefined {
  if (!isMarked(node)) return undefined;
  const mark = node.data[markKey] as Partial<NodeMark>;
  return typeof mark.id === 'string' ? (mark as NodeMark) : undefined;
}

const isEnd = (value: unknown): value is EndMark =>
  isObject(value) && typeof value['id'] === 'string' && typeof value['shown'] === 'string';

/** The mark of an edge, without an end that says nothing. */
export function edgeMark(edge: Edge): EdgeMark | undefined {
  if (!isMarked(edge)) return undefined;
  const { source, target, ...rest } = edge.data?.[markKey] as EdgeMark;
  return { ...rest, ...(isEnd(source) && { source }), ...(isEnd(target) && { target }) };
}

/** An object without some of its fields. */
export function without<Value extends object, Name extends keyof Value>(
  value: Value,
  ...names: readonly Name[]
): Omit<Value, Name> {
  const left: ReadonlySet<PropertyKey> = new Set(names);
  return Object.fromEntries(Object.entries(value).filter(([name]) => !left.has(name))) as Omit<Value, Name>;
}

/** An object with fields set, and with those taken away that are `undefined`. */
export function patched<Value extends object>(value: Value, fields: Readonly<Record<string, unknown>>): Value {
  const next = Object.entries({ ...value, ...fields }).filter(
    ([name, field]) => field !== undefined || !(name in fields),
  );
  return Object.fromEntries(next) as Value;
}

/** A node with another mark, or without one. */
export const withNodeMark = (node: Node, mark: NodeMark | undefined): Node => ({
  ...node,
  data: patched(node.data, { [markKey]: mark }),
});

/** An edge with another mark, or as it was before it had one. */
export function withEdgeMark(edge: Edge, mark: EdgeMark | undefined, wasBare: boolean): Edge {
  const data = patched(edge.data ?? {}, { [markKey]: mark });
  return !mark && wasBare && Object.keys(data).length === 0 ? without(edge, 'data') : { ...edge, data };
}

/** The node an edge belongs to at one end, wherever it is shown. */
export function trueEnd(edge: Edge, side: Side): string {
  const end = edgeMark(edge)?.[side];
  return end?.shown === edge[side] ? end.id : edge[side];
}
