import type { Rect, Viewport } from './geometry.js';
import type { HandleType } from './handles.js';
import type { NodeBase, Node } from './node.js';
import type { NodeConnection } from './connection.js';

/** The directions in which scrolling pans. */
export const PanOnScrollMode = {
  /** Any direction. */
  Free: 'free',
  /** Up and down only. */
  Vertical: 'vertical',
  /** Left and right only. */
  Horizontal: 'horizontal',
} as const;
/** The directions in which scrolling pans. */
export type PanOnScrollMode = (typeof PanOnScrollMode)[keyof typeof PanOnScrollMode];

/** Which nodes a selection rectangle takes. */
export const SelectionMode = {
  /** Every node it touches. */
  Partial: 'partial',
  /** Only nodes it contains. */
  Full: 'full',
} as const;
/** Which nodes a selection rectangle takes. */
export type SelectionMode = (typeof SelectionMode)[keyof typeof SelectionMode];

/** The pattern of the background. */
export const BackgroundVariant = {
  /** A line grid. */
  Lines: 'lines',
  /** A dot grid. */
  Dots: 'dots',
  /** A grid of crosses. */
  Cross: 'cross',
} as const;
/** The pattern of the background. */
export type BackgroundVariant = (typeof BackgroundVariant)[keyof typeof BackgroundVariant];

/** The kind of a resize control. */
export const ResizeControlVariant = {
  /** A line along a side. */
  Line: 'line',
  /** A square at a corner or side. */
  Handle: 'handle',
} as const;
/** The kind of a resize control. */
export type ResizeControlVariant = (typeof ResizeControlVariant)[keyof typeof ResizeControlVariant];

/** `auto` raises selections and sub flows, `basic` selections only, `manual` nothing. */
export type ZIndexMode = 'auto' | 'basic' | 'manual';

/** The colour scheme of a flow. */
export type ColorMode = 'light' | 'dark';

/** The unit of a padding written as a string. */
export type PaddingUnit = 'px' | '%';

/** A number (a fraction of the size) or a string with a unit. */
export type PaddingWithUnit = `${number}${PaddingUnit}` | number;

/** Space kept free around fitted content, for all sides or per side. */
export type Padding =
  | PaddingWithUnit
  | {
      top?: PaddingWithUnit;
      right?: PaddingWithUnit;
      bottom?: PaddingWithUnit;
      left?: PaddingWithUnit;
      x?: PaddingWithUnit;
      y?: PaddingWithUnit;
    };

/** How a change of the viewport is animated. */
export type ViewportHelperFunctionOptions = {
  duration?: number;
  ease?: (t: number) => number;
  interpolate?: 'smooth' | 'linear';
};

/** Options of `setCenter`. */
export type SetCenterOptions = ViewportHelperFunctionOptions & { zoom?: number };

/** Options of `fitBounds`. */
export type FitBoundsOptions = ViewportHelperFunctionOptions & { padding?: Padding };

/** Options of `fitView`. */
export type FitViewOptions<NodeType extends NodeBase = Node> = FitBoundsOptions & {
  includeHiddenNodes?: boolean;
  minZoom?: number;
  maxZoom?: number;
  nodes?: (NodeType | { id: string })[];
};

/** Sets the viewport. Resolves when the change has been shown. */
export type SetViewport = (viewport: Viewport, options?: ViewportHelperFunctionOptions) => Promise<boolean>;

/** Centres the viewport on a flow position. */
export type SetCenter = (x: number, y: number, options?: SetCenterOptions) => Promise<boolean>;

/** Fits the viewport to a rectangle of the flow. */
export type FitBounds = (bounds: Rect, options?: FitBoundsOptions) => Promise<boolean>;

/** A rectangle drawn by the user, with its start point. */
export type SelectionRect = Rect & { startX: number; startY: number };

/** A corner or side of the flow where a panel sits. */
export type PanelPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'center-left'
  | 'center-right';

/** A key, or several alternatives. `+` joins the keys of a combination. */
export type KeyCode = string | string[];

/** A side of a node that can be resized. */
export type ControlLinePosition = 'top' | 'bottom' | 'left' | 'right';

/** A side or corner that carries a resize control. */
export type ControlPosition = ControlLinePosition | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** The position and size of a node being resized. */
export type ResizeParams = Rect;

/** `ResizeParams` with the direction of growth on each axis: -1, 0 or 1. */
export type ResizeParamsWithDirection = ResizeParams & { direction: number[] };

/** Which connections of a node to observe. */
export type UseNodeConnectionsParams = {
  id?: string;
  onConnect?: (connections: NodeConnection[]) => void;
  onDisconnect?: (connections: NodeConnection[]) => void;
} & ({ handleType: HandleType; handleId?: string } | { handleType?: HandleType; handleId?: never });

/** Receives the errors and warnings of a flow. */
export type OnError = (id: string, message: string) => void;
