import type {
  AriaLabelConfig,
  ColorMode,
  ConnectionLineType,
  ConnectionMode,
  CoordinateExtent,
  DefaultEdgeOptions,
  EdgeMarkerType,
  FitViewOptions,
  IsValidConnection,
  KeyCode,
  NodeOrigin,
  PanelPosition,
  PanOnScrollMode,
  SelectionMode,
  SnapGrid,
  StyleDeclarations,
  Viewport,
  ZIndexMode,
} from '@wireloom/kernel';
import type { BeforeConnect, BeforeReconnect, OnBeforeDelete } from './guards';

/** Where key presses are heard. */
export type KeyScope = 'document' | 'element';

/** Options of the attribution. */
export interface ProOptions {
  /** Upstream's field for its paying customers. It has no effect here. */
  readonly account?: string;
  /** Hides the attribution. */
  readonly hideAttribution?: boolean;
}

/**
 * Every option of a flow with its value. `FlowOptions.get(name)` answers from the input, then from
 * the nearest `withDefaults()`, then with the default named here.
 */
export interface FlowOptionValues {
  /**
   * Identifies the flow: marker ids, description ids and the ids of the elements it writes start with it.
   * Give each flow of a page its own when several share a document that is not rendered by one application.
   *
   * @default a number that counts the flows of the application
   */
  id: string;
  /**
   * Whether the application applies every change. The flow then only emits changesets and renders what it
   * is given.
   *
   * @default `false`
   */
  controlled: boolean;
  /**
   * Logs every transaction with its origin, label and changes. Development only.
   *
   * @default `false`
   */
  debug: boolean;
  /**
   * The width of the container in pixels, for the server and the first render.
   *
   * @default measured in the browser
   */
  width: number | undefined;
  /**
   * The height of the container in pixels, for the server and the first render.
   *
   * @default measured in the browser
   */
  height: number | undefined;
  /**
   * The point of a node its position refers to: `[0, 0]` is the top left corner, `[0.5, 0.5]` the centre.
   *
   * @default `[0, 0]`
   */
  nodeOrigin: NodeOrigin;
  /**
   * The area nodes must stay in.
   *
   * @default infinite
   */
  nodeExtent: CoordinateExtent;
  /**
   * Raises a node above the others while it is selected.
   *
   * @default `true`
   */
  elevateNodesOnSelect: boolean;
  /**
   * How the stacking order of nodes and edges is computed.
   *
   * @default `'basic'`
   */
  zIndexMode: ZIndexMode;
  /**
   * Renders only the nodes and edges inside the visible area.
   *
   * An edge counts as visible when the box around its two nodes is, as in xyflow: an edge that curves out of
   * that box is left out while a part of it could still be seen. A node that has not been measured or is being
   * dragged is always rendered.
   *
   * @default `false`
   */
  onlyRenderVisibleElements: boolean;
  /**
   * Fields every edge has unless it sets them itself. New edges get them too.
   *
   * @default `{}`
   */
  defaultEdgeOptions: DefaultEdgeOptions;
  /**
   * Raises an edge above the others while it is selected.
   *
   * @default `true`
   */
  elevateEdgesOnSelect: boolean;
  /**
   * The colour of a marker without one. `null` leaves the colour to CSS.
   *
   * @default `'#b1b1b7'`
   */
  defaultMarkerColor: string | null;
  /**
   * The viewport of the first render. Not read again.
   *
   * @default `{ x: 0, y: 0, zoom: 1 }`
   */
  defaultViewport: Viewport;
  /**
   * The smallest zoom a user can reach.
   *
   * @default `0.5`
   */
  minZoom: number;
  /**
   * The largest zoom a user can reach.
   *
   * @default `2`
   */
  maxZoom: number;
  /**
   * The area the viewport must stay in.
   *
   * @default infinite
   */
  translateExtent: CoordinateExtent;
  /**
   * Whether dragging the pane moves the viewport; a list names the mouse buttons that do.
   *
   * @default `true`
   */
  panOnDrag: boolean | readonly number[];
  /**
   * Whether the wheel moves the viewport instead of zooming.
   *
   * @default `false`
   */
  panOnScroll: boolean;
  /**
   * How far one wheel step moves the viewport.
   *
   * @default `0.5`
   */
  panOnScrollSpeed: number;
  /**
   * The direction the wheel moves the viewport in.
   *
   * @default `'free'`
   */
  panOnScrollMode: PanOnScrollMode;
  /**
   * Whether the wheel zooms.
   *
   * @default `true`
   */
  zoomOnScroll: boolean;
  /**
   * Whether a pinch zooms.
   *
   * @default `true`
   */
  zoomOnPinch: boolean;
  /**
   * Whether a double click on the pane zooms in.
   *
   * @default `true`
   */
  zoomOnDoubleClick: boolean;
  /**
   * Whether the page stays still while the pointer scrolls over the flow.
   *
   * @default `true`
   */
  preventScrolling: boolean;
  /**
   * How many pixels the pointer moves before a press on the pane is a drag and not a click.
   *
   * @default `1`
   */
  paneDragThreshold: number;
  /**
   * The class of an area where the wheel scrolls its content. The directive `wlNoWheel` does the same.
   *
   * @default `'nowheel'`
   */
  noWheelClass: string;
  /**
   * The class of an area that does not move the viewport. The directive `wlNoPan` does the same.
   *
   * @default `'nopan'`
   */
  noPanClass: string;
  /**
   * The class of an area that does not drag its node. The directive `wlNoDrag` does the same.
   *
   * @default `'nodrag'`
   */
  noDragClass: string;
  /**
   * The class of an area whose key presses run no command. The directive `wlNoKey` does the same.
   *
   * @default `'nokey'`
   */
  noKeyClass: string;
  /**
   * Whether nodes can be dragged, unless a node says otherwise.
   *
   * @default `true`
   */
  nodesDraggable: boolean;
  /**
   * How many pixels the pointer moves before a press on a node is a drag.
   *
   * @default `1`
   */
  nodeDragThreshold: number;
  /**
   * Whether dragged nodes and new connections snap to the grid.
   *
   * @default `false`
   */
  snapToGrid: boolean;
  /**
   * The size of a cell of the grid.
   *
   * @default `[15, 15]`
   */
  snapGrid: SnapGrid;
  /**
   * Moves the viewport when a node is dragged to the edge of the container.
   *
   * @default `true`
   */
  autoPanOnNodeDrag: boolean;
  /**
   * How fast the viewport moves by itself.
   *
   * @default `15`
   */
  autoPanSpeed: number;
  /**
   * Whether pressing a node to drag it also selects it.
   *
   * @default `true`
   */
  selectNodesOnDrag: boolean;
  /**
   * Whether the ends of an edge can be dragged to another handle, unless an edge says otherwise.
   *
   * @default `false`
   */
  edgesReconnectable: boolean;
  /**
   * The radius of the area at the end of an edge that starts a reconnection.
   *
   * @default `10`
   */
  reconnectRadius: number;
  /**
   * Whether handles can be connected, unless a node or handle says otherwise.
   *
   * @default `true`
   */
  nodesConnectable: boolean;
  /**
   * `strict` connects a source with a target only, `loose` any two handles.
   *
   * @default `'strict'`
   */
  connectionMode: ConnectionMode;
  /**
   * The distance in which a connection snaps to a handle.
   *
   * @default `20`
   */
  connectionRadius: number;
  /**
   * How many pixels the pointer moves before a press on a handle starts a connection.
   *
   * @default `1`
   */
  connectionDragThreshold: number;
  /**
   * Whether two handles can be connected with one click on each.
   *
   * @default `true`
   */
  connectOnClick: boolean;
  /**
   * Moves the viewport when a connection is dragged to the edge of the container.
   *
   * @default `true`
   */
  autoPanOnConnect: boolean;
  /**
   * The path of the line shown while connecting.
   *
   * @default `'default'`
   */
  connectionLineType: ConnectionLineType;
  /**
   * Whether a connection may be made. Asked while the pointer is over a handle, so it must be fast. The
   * `canConnect` guard.
   *
   * @default every connection
   */
  isValidConnection: IsValidConnection | undefined;
  /**
   * Asked before a new edge is added; may rewrite or refuse it, also later.
   *
   * @default accepts
   */
  beforeConnect: BeforeConnect | undefined;
  /**
   * Asked before an edge is moved to another handle; may rewrite or refuse it, also later.
   *
   * @default accepts
   */
  beforeReconnect: BeforeReconnect | undefined;
  /**
   * Asked before nodes and edges are deleted; may reduce or refuse the deletion, also later.
   *
   * @default accepts
   */
  beforeDelete: OnBeforeDelete | undefined;
  /**
   * Whether nodes and edges can be selected, unless one says otherwise.
   *
   * @default `true`
   */
  elementsSelectable: boolean;
  /**
   * Whether dragging the pane draws a selection rectangle without a key.
   *
   * @default `false`
   */
  selectionOnDrag: boolean;
  /**
   * Whether the rectangle selects nodes it contains or nodes it touches.
   *
   * @default `'full'`
   */
  selectionMode: SelectionMode;
  /**
   * Moves the viewport when the selection rectangle is dragged to the edge of the container.
   *
   * @default `true`
   */
  autoPanOnSelection: boolean;
  /**
   * The key that deletes the selection. `null` switches it off.
   *
   * @default `'Backspace'`
   */
  deleteKeyCode: KeyCode | null;
  /**
   * The key that draws a selection rectangle while it is held.
   *
   * @default `'Shift'`
   */
  selectionKeyCode: KeyCode | null;
  /**
   * The key that adds to the selection while it is held.
   *
   * @default `'Meta' on macOS, else 'Control'`
   */
  multiSelectionKeyCode: KeyCode | null;
  /**
   * The key that lets a drag move the viewport while it is held.
   *
   * @default `'Space'`
   */
  panActivationKeyCode: KeyCode | null;
  /**
   * The key that lets the wheel zoom while it is held.
   *
   * @default `'Meta' on macOS, else 'Control'`
   */
  zoomActivationKeyCode: KeyCode | null;
  /**
   * Where key presses are heard: anywhere in the document, or only while the focus is inside the flow. With
   * several flows on one page `element` keeps a key press from reaching all of them.
   *
   * @default `'document'`
   */
  keyScope: KeyScope;
  /**
   * Whether nodes can be focused with the keyboard, unless a node says otherwise.
   *
   * @default `true`
   */
  nodesFocusable: boolean;
  /**
   * Whether edges can be focused with the keyboard, unless an edge says otherwise.
   *
   * @default `true`
   */
  edgesFocusable: boolean;
  /**
   * Switches off selecting and moving elements with the keyboard.
   *
   * @default `false`
   */
  disableKeyboardA11y: boolean;
  /**
   * Labels and announcements that replace the built-in English ones.
   *
   * @default `{}`
   */
  ariaLabelConfig: Partial<AriaLabelConfig>;
  /**
   * Moves the viewport when a node or an edge outside the visible area gets the focus.
   *
   * @default `true`
   */
  autoPanOnNodeFocus: boolean;
  /**
   * Whether the first viewport shows all nodes.
   *
   * @default `false`
   */
  fitView: boolean;
  /**
   * How the initial `fitView` is done.
   *
   * @default `{}`
   */
  fitViewOptions: FitViewOptions;
  /**
   * The corner of the attribution.
   *
   * @default `'bottom-right'`
   */
  attributionPosition: PanelPosition;
  /**
   * Options of the attribution, as upstream.
   *
   * @default `{}`
   */
  proOptions: ProOptions;
  /**
   * Draws the flow in light or dark colours, whatever the page uses.
   *
   * @default the colour scheme of the page
   */
  forceColorMode: ColorMode | undefined;
  /**
   * Styles of the line shown while connecting.
   *
   * @default none
   */
  connectionLineStyle: StyleDeclarations | undefined;
  /**
   * Styles of the `svg` element around that line.
   *
   * @default none
   */
  connectionLineContainerStyle: StyleDeclarations | undefined;
  /**
   * A class for the line shown while connecting.
   *
   * @default none
   */
  connectionLineClass: string | undefined;
  /**
   * The marker at the start of the line shown while connecting.
   *
   * @default none
   */
  connectionLineMarkerStart: EdgeMarkerType | undefined;
  /**
   * The marker at the end of the line shown while connecting.
   *
   * @default none
   */
  connectionLineMarkerEnd: EdgeMarkerType | undefined;
}

/** The name of an option. */
export type FlowOptionName = keyof FlowOptionValues;

/**
 * Inputs that feed the options: a signal per option, `undefined` when the input is not set. A
 * directive whose inputs have the names of options can be passed as it is.
 */
export type FlowOptionSource = {
  readonly [Name in FlowOptionName]?: () => FlowOptionValues[Name] | undefined;
};

/** Default values for options, for `withDefaults()`. */
export type FlowDefaults = Partial<Omit<FlowOptionValues, 'id' | 'width' | 'height'>>;

/** The options the lock button of the controls switches. */
export type InteractivityOption = 'nodesDraggable' | 'nodesConnectable' | 'elementsSelectable';
