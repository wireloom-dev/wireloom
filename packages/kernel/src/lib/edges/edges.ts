import type {
  Connection,
  ConnectionMode,
  Edge,
  EdgeBase,
  EdgeEndpoints,
  EdgeMarker,
  EdgeMarkerType,
  ErrorCode,
  HandleType,
  InternalNode,
  MarkerProps,
  NodeGeometry,
  NodeHandleBounds,
  OnError,
  Position,
  Rect,
  Transform,
  XYPosition,
  ZIndexMode,
} from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-023');

/** `[path, labelX, labelY, offsetX, offsetY]`. */
export type EdgePathResult = [path: string, labelX: number, labelY: number, offsetX: number, offsetY: number];

/** The two end points of an edge. */
export type EdgeEndPoints = { sourceX: number; sourceY: number; targetX: number; targetY: number };

/** Parameters of `getStraightPath`. */
export type GetStraightPathParams = EdgeEndPoints;

/** Parameters of `getBezierPath` and `getSimpleBezierPath`. */
export type GetBezierPathParams = EdgeEndPoints & {
  sourcePosition?: Position;
  targetPosition?: Position;
  curvature?: number;
};

/** Parameters of `getSmoothStepPath`. */
export type GetSmoothStepPathParams = EdgeEndPoints & {
  sourcePosition?: Position;
  targetPosition?: Position;
  borderRadius?: number;
  centerX?: number;
  centerY?: number;
  offset?: number;
  stepPosition?: number;
};

/** A named path function. */
export type EdgePathFn = (params: GetSmoothStepPathParams & GetBezierPathParams) => EdgePathResult;

/** The end points of an edge, or why there are none. */
export type EdgeEndpointsResult =
  Readonly<{ endpoints: EdgeEndpoints }> | Readonly<{ endpoints: null; code?: ErrorCode; handleType?: HandleType }>;

/** The options of `addEdge` and `reconnectEdge`. */
export type EdgeListOptions = { getEdgeId?: (edge: Connection | EdgeBase) => string; onError?: OnError };

/** A bezier path. */
export const getBezierPath: (params: GetBezierPathParams) => EdgePathResult = todo;
/** A bezier path with simple control points. */
export const getSimpleBezierPath: (params: Omit<GetBezierPathParams, 'curvature'>) => EdgePathResult = todo;
/** A path of right angles, rounded by `borderRadius`. */
export const getSmoothStepPath: (params: GetSmoothStepPathParams) => EdgePathResult = todo;
/** A straight path. */
export const getStraightPath: (params: GetStraightPathParams) => EdgePathResult = todo;
/** Where the label of a bezier edge sits: `[x, y, offsetX, offsetY]`. */
export const getBezierEdgeCenter: (
  params: EdgeEndPoints & {
    sourceControlX: number;
    sourceControlY: number;
    targetControlX: number;
    targetControlY: number;
  },
) => [number, number, number, number] = todo;
/** The centre between two end points: `[x, y, offsetX, offsetY]`. */
export const getEdgeCenter: (params: EdgeEndPoints) => [number, number, number, number] = todo;
/** Where an edge starts and ends. */
export const resolveEdgeEndpoints: (
  edge: EdgeBase,
  source: NodeGeometry,
  target: NodeGeometry,
  handles: Readonly<{ source?: NodeHandleBounds; target?: NodeHandleBounds }>,
  connectionMode: ConnectionMode,
) => EdgeEndpointsResult = todo;
/** The stacking order of an edge. */
export const getElevatedEdgeZIndex: (params: {
  sourceNode: InternalNode;
  targetNode: InternalNode;
  selected?: boolean;
  zIndex?: number;
  elevateOnSelect?: boolean;
  zIndexMode?: ZIndexMode;
}) => number = todo;
/** Whether any part of an edge is in the visible area. */
export const isEdgeVisible: (params: {
  source: NodeGeometry;
  target: NodeGeometry;
  width: number;
  height: number;
  transform: Transform;
}) => boolean = todo;
/** Edge ids grouped by stacking order. */
export const groupEdgesByZ: (edges: readonly { id: string; z: number }[]) => { z: number; ids: string[] }[] = todo;
/** The default id of a new edge. */
export const getEdgeId: (edge: Connection | EdgeBase) => string = todo;
/** The edges with one added; duplicates are ignored. */
export const addEdge: <E extends EdgeBase = Edge>(edge: E | Connection, edges: E[], options?: EdgeListOptions) => E[] =
  todo;
/** The edges with one connected elsewhere. */
export const reconnectEdge: <E extends EdgeBase = Edge>(
  oldEdge: E,
  connection: Connection,
  edges: E[],
  options?: EdgeListOptions & { shouldReplaceId?: boolean },
) => E[] = todo;
/** The id a marker is referenced by. */
export const getMarkerId: (marker: EdgeMarkerType | undefined, id?: string | null) => string = todo;
/** The distinct markers of a list of edges. */
export const createMarkerIds: (
  edges: readonly EdgeBase[],
  options: {
    id?: string | null;
    defaultColor?: string | null;
    defaultMarkerStart?: EdgeMarkerType;
    defaultMarkerEnd?: EdgeMarkerType;
  },
) => MarkerProps[] = todo;
/** What a renderer draws for a marker. */
export const describeMarker: (marker: EdgeMarker) => { viewBox: string; points: string; closed: boolean } = todo;
/** The box around a path. */
export const getPathBounds: (path: string) => Rect = todo;
/** The point and tangent at a fraction of a path. */
export const getPointAtFraction: (path: string, fraction: number) => { point: XYPosition; tangent: XYPosition } = todo;
/** The point of a path nearest to a position. */
export const getNearestPointOnPath: (path: string, position: XYPosition) => XYPosition = todo;
/** A path as a polyline that stays within `maxError` of the curve. */
export const samplePath: (path: string, maxError: number) => XYPosition[] = todo;
/** The built-in path functions by edge type. */
export const edgePaths: Readonly<Record<'default' | 'straight' | 'step' | 'smoothstep' | 'simplebezier', EdgePathFn>> =
  {
    default: todo,
    straight: todo,
    step: todo,
    smoothstep: todo,
    simplebezier: todo,
  };
