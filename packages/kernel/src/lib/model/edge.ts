import type { Position, XYPosition } from './geometry.js';
import type { HandleType } from './handles.js';
import type { DomAttributes, StyleDeclarations } from './node.js';

/** The built-in marker shapes. */
export const MarkerType = {
  /** An open arrow head. */
  Arrow: 'arrow',
  /** A filled arrow head. */
  ArrowClosed: 'arrowclosed',
} as const;
/** The built-in marker shapes. */
export type MarkerType = (typeof MarkerType)[keyof typeof MarkerType];

/** The configuration of a marker at one end of an edge. */
export type EdgeMarker = {
  type: MarkerType;
  color?: string | null;
  width?: number;
  height?: number;
  markerUnits?: string;
  orient?: string;
  strokeWidth?: number;
};

/** The id of a custom marker, or a marker configuration. */
export type EdgeMarkerType = string | EdgeMarker;

/** A marker configuration with the id it is drawn under. */
export type MarkerProps = EdgeMarker & { id: string };

/** The shape of the line drawn while a connection is being made. */
export const ConnectionLineType = {
  /** A bezier curve. */
  Bezier: 'default',
  /** A straight line. */
  Straight: 'straight',
  /** Right angles. */
  Step: 'step',
  /** Right angles with rounded corners. */
  SmoothStep: 'smoothstep',
  /** A bezier curve with simple control points. */
  SimpleBezier: 'simplebezier',
} as const;
/** The shape of the line drawn while a connection is being made. */
export type ConnectionLineType = (typeof ConnectionLineType)[keyof typeof ConnectionLineType];

/** Options of a smooth step path. */
export type SmoothStepPathOptions = {
  offset?: number;
  borderRadius?: number;
  stepPosition?: number;
};

/** Options of a step path. */
export type StepPathOptions = {
  offset?: number;
};

/** Options of a bezier path. */
export type BezierPathOptions = {
  curvature?: number;
};

/** The edge fields that upstream declares in its framework independent package. */
export type EdgeBase<
  EdgeData extends Record<string, unknown> = Record<string, unknown>,
  EdgeType extends string | undefined = string | undefined,
> = {
  id: string;
  type?: EdgeType;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  animated?: boolean;
  hidden?: boolean;
  deletable?: boolean;
  selectable?: boolean;
  data?: EdgeData;
  selected?: boolean;
  markerStart?: EdgeMarkerType;
  markerEnd?: EdgeMarkerType;
  zIndex?: number;
  ariaLabel?: string;
  interactionWidth?: number;
};

/** The label of an edge and how it looks. */
export type EdgeLabelOptions = {
  label?: string | number;
  labelStyle?: StyleDeclarations;
  labelShowBg?: boolean;
  labelBgStyle?: StyleDeclarations;
  labelBgPadding?: [number, number];
  labelBgBorderRadius?: number;
};

/** An edge of a flow. */
export type Edge<
  EdgeData extends Record<string, unknown> = Record<string, unknown>,
  EdgeType extends string | undefined = string | undefined,
> = EdgeBase<EdgeData, EdgeType> &
  EdgeLabelOptions & {
    style?: StyleDeclarations;
    class?: string;
    /** Alias of `class`, so data written for React Flow works unchanged. */
    className?: string;
    reconnectable?: boolean | HandleType;
    focusable?: boolean;
    ariaRole?: string;
    domAttributes?: DomAttributes;
    /**
     * Read by the path function of the edge's `type`. `points` is for custom path functions, such as the ones of
     * a router or of an edge with waypoints: where the line goes between its two ends, in flow coordinates. The
     * built-in types ignore it.
     */
    pathOptions?: SmoothStepPathOptions & BezierPathOptions & { points?: readonly XYPosition[] };
  };

/** Values every new edge starts with. */
export type DefaultEdgeOptions = Omit<Edge, 'id' | 'source' | 'target' | 'sourceHandle' | 'targetHandle' | 'selected'>;

/** Where an edge starts and ends, and the side it leaves and enters by. */
export type EdgePosition = {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  sourcePosition: Position;
  targetPosition: Position;
};

/** The end points of one edge as an immutable value. */
export type EdgeEndpoints = Readonly<EdgePosition>;
