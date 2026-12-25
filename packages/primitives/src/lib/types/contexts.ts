import type { Signal } from '@angular/core';
import type { Edge, EdgeEndpoints, EdgeLabelOptions, Node, StyleDeclarations } from '@wireloom/kernel';

/** What a custom node gets, as inputs or as the context of its template. The names are upstream's. */
export type NodeProps<NodeType extends Node = Node> = NodeType extends unknown
  ? Pick<
      NodeType,
      'id' | 'data' | 'width' | 'height' | 'sourcePosition' | 'targetPosition' | 'dragHandle' | 'parentId'
    > &
      Required<
        Pick<NodeType, 'type' | 'dragging' | 'zIndex' | 'selectable' | 'deletable' | 'selected' | 'draggable'>
      > & {
        /** Whether the handles of the node can be connected. */
        isConnectable: boolean;
        /** The absolute position of the left side. */
        positionAbsoluteX: number;
        /** The absolute position of the top. */
        positionAbsoluteY: number;
      }
  : never;

/** What a custom edge gets, as inputs or as the context of its template. The names are upstream's. */
export type EdgeProps<EdgeType extends Edge = Edge> = EdgeType extends unknown
  ? Pick<EdgeType, 'id' | 'data' | 'source' | 'target' | 'pathOptions' | 'interactionWidth'> &
      Required<Pick<EdgeType, 'type' | 'animated' | 'selected' | 'selectable' | 'deletable'>> &
      EdgeEndpoints &
      EdgeLabelOptions & {
        /** Styles of the path. */
        style?: StyleDeclarations;
        /** The handle the edge starts at, `null` for the only one. */
        sourceHandleId?: string | null;
        /** The handle the edge ends at, `null` for the only one. */
        targetHandleId?: string | null;
        /** The reference to the marker at the start: `url(#…)`. */
        markerStart?: string;
        /** The reference to the marker at the end: `url(#…)`. */
        markerEnd?: string;
      }
  : never;

/** The node the caller is inside, with one signal per property. A signal changes only when its property does. */
export type NodeContext<NodeType extends Node = Node> = NodeType extends unknown
  ? { readonly [Key in keyof NodeProps<NodeType>]-?: Signal<NodeProps<NodeType>[Key]> }
  : never;

/** The edge the caller is inside, with one signal per property. A signal changes only when its property does. */
export type EdgeContext<EdgeType extends Edge = Edge> = EdgeType extends unknown
  ? { readonly [Key in keyof EdgeProps<EdgeType>]-?: Signal<EdgeProps<EdgeType>[Key]> } & {
      /** Where the edge starts and ends, all six values at once, as `getBezierPath()` and the other path functions take them. */
      readonly endpoints: Signal<EdgeEndpoints>;
    }
  : never;

/** The context of `<ng-template wlNodeType="task" let-node>`; `let-data="data"` works too. */
export type NodeTemplateContext<NodeType extends Node = Node> = NodeProps<NodeType> & {
  /** All properties of the node. */
  $implicit: NodeProps<NodeType>;
};

/** The context of `<ng-template wlEdgeType="button" let-edge>`; `let-data="data"` works too. */
export type EdgeTemplateContext<EdgeType extends Edge = Edge> = EdgeProps<EdgeType> & {
  /** All properties of the edge. */
  $implicit: EdgeProps<EdgeType>;
};

/**
 * The members of a union with a given `type`. When none has it, for example because the union is
 * plain `Node`, it is the union itself.
 */
export type OfType<Element extends Node | Edge, Name> = [Extract<Element, { type: Name }>] extends [never]
  ? Element
  : Extract<Element, { type: Name }>;
