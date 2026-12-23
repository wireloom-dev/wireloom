// The smallest subset of the data model the hosting question needs. Field names follow upstream.

export interface XY {
  x: number;
  y: number;
}

export interface Node<
  Data extends Record<string, unknown> = Record<string, unknown>,
  Type extends string = string,
> {
  id: string;
  type: Type;
  position: XY;
  data: Data;
  selected?: boolean;
  dragging?: boolean;
  zIndex?: number;
}

export interface Edge<
  Data extends Record<string, unknown> = Record<string, unknown>,
  Type extends string = string,
> {
  id: string;
  type: Type;
  source: string;
  target: string;
  data?: Data;
  selected?: boolean;
  label?: string;
}

type DataOf<N> = N extends { data?: infer D } ? Exclude<D, undefined> : Record<string, unknown>;
type TypeOf<N> = N extends { type: infer T } ? T : string;

/** What a custom node receives, whichever way it is hosted. */
export interface NodeProps<N extends Node = Node> {
  id: string;
  type: TypeOf<N>;
  data: DataOf<N>;
  selected: boolean;
  dragging: boolean;
  zIndex: number;
  positionAbsoluteX: number;
  positionAbsoluteY: number;
  isConnectable: boolean;
}

/** What a custom edge receives, whichever way it is hosted. */
export interface EdgeProps<E extends Edge = Edge> {
  id: string;
  type: TypeOf<E>;
  source: string;
  target: string;
  data: DataOf<E> | undefined;
  selected: boolean;
  label: string | undefined;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
}

export const NODE_PROP_NAMES = [
  'id',
  'type',
  'data',
  'selected',
  'dragging',
  'zIndex',
  'positionAbsoluteX',
  'positionAbsoluteY',
  'isConnectable',
] as const satisfies readonly (keyof NodeProps)[];

export const EDGE_PROP_NAMES = [
  'id',
  'type',
  'source',
  'target',
  'data',
  'selected',
  'label',
  'sourceX',
  'sourceY',
  'targetX',
  'targetY',
] as const satisfies readonly (keyof EdgeProps)[];

export function toNodeProps(node: Node): NodeProps {
  return {
    id: node.id,
    type: node.type,
    data: node.data,
    selected: node.selected ?? false,
    dragging: node.dragging ?? false,
    zIndex: node.zIndex ?? 0,
    positionAbsoluteX: node.position.x,
    positionAbsoluteY: node.position.y,
    isConnectable: true,
  };
}

export function toEdgeProps(edge: Edge, source: Node | undefined, target: Node | undefined): EdgeProps {
  return {
    id: edge.id,
    type: edge.type,
    source: edge.source,
    target: edge.target,
    data: edge.data,
    selected: edge.selected ?? false,
    label: edge.label,
    sourceX: (source?.position.x ?? 0) + 60,
    sourceY: (source?.position.y ?? 0) + 40,
    targetX: (target?.position.x ?? 0) + 60,
    targetY: target?.position.y ?? 0,
  };
}
