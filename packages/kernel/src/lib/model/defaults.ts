/*
 * Every default of the upstream flow component and engine, in one place. The comment above a value
 * names where it was read at the pinned commit: `react:` is packages/react/src, `system:` is
 * packages/system/src. Never copy one of these numbers into another file.
 */
import type { CoordinateExtent, NodeOrigin, SnapGrid, XYPosition } from './geometry.js';
import { Position } from './geometry.js';
import { ConnectionLineType } from './edge.js';
import { ConnectionMode } from './connection.js';
import { PanOnScrollMode, SelectionMode, type ZIndexMode } from './options.js';

// system:utils/constants.ts:35
/** No bounds. */
export const infiniteExtent: CoordinateExtent = [
  [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY],
  [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
];

/** The defaults of the flow and of its engine. */
export const defaults = {
  // react:container/ReactFlow/index.tsx:87
  minZoom: 0.5,
  // react:container/ReactFlow/index.tsx:88
  maxZoom: 2,
  // react:container/ReactFlow/index.tsx:89
  translateExtent: infiniteExtent,
  // react:store/initialState.ts:82
  nodeExtent: infiniteExtent,
  // react:container/ReactFlow/init-values.ts:3
  nodeOrigin: [0, 0] as NodeOrigin,
  // react:container/ReactFlow/init-values.ts:4
  defaultViewport: { x: 0, y: 0, zoom: 1 },
  // system:utils/constants.ts:41
  fitViewPadding: '5%',

  // react:store/initialState.ts:129
  snapGrid: [15, 15] as SnapGrid,
  // react:store/initialState.ts:130
  snapToGrid: false,
  // react:store/initialState.ts:127
  nodeDragThreshold: 1,
  // react:store/initialState.ts:128
  connectionDragThreshold: 1,
  // react:container/ReactFlow/index.tsx:106
  paneDragThreshold: 1,
  // react:store/initialState.ts:150
  connectionRadius: 20,
  // system:xyhandle/utils.ts:33
  closestHandleSearchDistance: 250,
  // react:container/ReactFlow/index.tsx:116
  reconnectRadius: 10,

  // react:store/initialState.ts:149
  autoPanSpeed: 15,
  // system:utils/general.ts:72
  autoPanDistance: 40,
  // react:store/initialState.ts:146
  autoPanOnConnect: true,
  // react:store/initialState.ts:147
  autoPanOnNodeDrag: true,
  // react:store/initialState.ts:148
  autoPanOnNodeFocus: true,
  // react:container/ReactFlow/index.tsx:133
  autoPanOnSelection: true,

  // react:store/initialState.ts:131
  nodesDraggable: true,
  // react:store/initialState.ts:132
  nodesConnectable: true,
  // react:store/initialState.ts:133
  nodesFocusable: true,
  // react:store/initialState.ts:134
  edgesFocusable: true,
  // react:store/initialState.ts:135. Wireloom's own input defaults to false (see plan/PARITY.md).
  edgesReconnectable: true,
  // react:container/ReactFlow/index.tsx:85
  elementsSelectable: true,
  // react:store/initialState.ts:139
  selectNodesOnDrag: true,
  // react:store/initialState.ts:144
  connectOnClick: true,
  // react:container/ReactFlow/index.tsx:69
  selectionOnDrag: false,
  // react:container/ReactFlow/index.tsx:70
  selectionMode: SelectionMode.Full,
  // react:store/initialState.ts:123
  connectionMode: ConnectionMode.Strict,
  // react:container/ReactFlow/index.tsx:63
  connectionLineType: ConnectionLineType.Bezier,
  // react:container/ReactFlow/index.tsx:76
  onlyRenderVisibleElements: false,
  // react:container/ReactFlow/index.tsx:130
  disableKeyboardA11y: false,

  // react:container/ReactFlow/index.tsx:99
  panOnDrag: true,
  // react:container/ReactFlow/index.tsx:95
  panOnScroll: false,
  // react:container/ReactFlow/index.tsx:96
  panOnScrollSpeed: 0.5,
  // react:container/ReactFlow/index.tsx:97
  panOnScrollMode: PanOnScrollMode.Free,
  // react:container/ReactFlow/index.tsx:93
  zoomOnScroll: true,
  // react:container/ReactFlow/index.tsx:94
  zoomOnPinch: true,
  // react:container/ReactFlow/index.tsx:98
  zoomOnDoubleClick: true,
  // react:container/ReactFlow/index.tsx:90
  preventScrolling: true,
  // react:hooks/useViewportHelper.ts:26. Zoom out divides by it.
  zoomStep: 1.2,
  // system:xypanzoom/eventhandler.ts:143. Milliseconds without a wheel event that end the gesture.
  wheelEndDelay: 150,
  // system:xypanzoom/eventhandler.ts:104. Pixels per line when a wheel reports lines.
  wheelLineHeight: 20,
  // system:xypanzoom/utils.ts:66. Zoom exponent per unit of wheel delta, by delta mode: pixel, line, page.
  wheelZoomFactors: [0.002, 0.05, 1] as readonly [number, number, number],
  // system:xypanzoom/utils.ts:64. Extra factor for a pinch (control and wheel) on macOS.
  macPinchZoomFactor: 10,
  // d3-zoom 3.0.1:src/zoom.js, `dblclicked`. Zoomed out with the shift key.
  doubleClickZoomFactor: 2,
  // d3-zoom 3.0.1:src/zoom.js, `duration`. Milliseconds.
  doubleClickZoomDuration: 250,
  // d3-zoom 3.0.1:src/zoom.js, `touchDelay`. Milliseconds in which a second tap makes a double tap.
  doubleTapDelay: 500,
  // d3-zoom 3.0.1:src/zoom.js, `tapDistance`. Pixels between the taps.
  doubleTapDistance: 10,

  // react:container/ReactFlow/index.tsx:67
  deleteKeyCode: 'Backspace',
  // react:container/ReactFlow/index.tsx:68
  selectionKeyCode: 'Shift',
  // react:container/ReactFlow/index.tsx:71
  panActivationKeyCode: 'Space',
  // react:container/ReactFlow/index.tsx:72. The platform is an input; nothing here asks a browser.
  multiSelectionKeyCode: { mac: 'Meta', other: 'Control' },
  // react:container/ReactFlow/index.tsx:73
  zoomActivationKeyCode: { mac: 'Meta', other: 'Control' },
  // react:components/NodeWrapper/utils.tsx:10
  arrowKeyDiffs: {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
  } as Readonly<Record<string, Readonly<XYPosition>>>,
  // react:hooks/useMoveSelectedNodes.ts:31. Without a snap grid.
  arrowKeyStep: 5,
  // react:components/NodeWrapper/index.tsx:140. With shift held.
  arrowKeyShiftFactor: 4,
  // system:utils/constants.ts:43
  elementSelectionKeys: ['Enter', ' ', 'Escape'] as readonly string[],

  // system:utils/store.ts:40
  elevateNodesOnSelect: true,
  // react:container/ReactFlow/index.tsx:129
  elevateEdgesOnSelect: true,
  // react:container/ReactFlow/index.tsx:150
  zIndexMode: 'basic' as ZIndexMode,
  // system:utils/store.ts:34
  selectedNodeZ: 1000,
  // system:utils/store.ts:35
  rootParentZIncrement: 10,
  // system:utils/edges/general.ts:60
  selectedEdgeZ: 1000,

  // react:components/Handle/index.tsx:89
  handleType: 'source' as const,
  // react:components/Handle/index.tsx:90
  handlePosition: Position.Top,
  // react:components/Handle/index.tsx:92. Also connectable as start and as end (lines 93 and 94).
  handleConnectable: true,
  // system:utils/store.ts:98. Width and height of a declared handle without a size.
  declaredHandleSize: 1,

  // react:components/Edges/BaseEdge.tsx:44
  edgeInteractionWidth: 20,
  // system:utils/edges/bezier-edge.ts:128
  bezierCurvature: 0.25,
  // system:utils/edges/smoothstep-edge.ts:278
  smoothStepBorderRadius: 5,
  // system:utils/edges/smoothstep-edge.ts:281
  smoothStepOffset: 20,
  // system:utils/edges/smoothstep-edge.ts:282
  smoothStepStepPosition: 0.5,
  // react:components/Edges/EdgeText.tsx:14
  labelShowBg: true,
  // react:components/Edges/EdgeText.tsx:7
  labelBgPadding: [2, 4] as readonly [number, number],
  // react:components/Edges/EdgeText.tsx:17
  labelBgBorderRadius: 2,
  // react:container/ReactFlow/index.tsx:92
  markerColor: '#b1b1b7',
  // react:container/EdgeRenderer/MarkerDefinitions.tsx:17. Width and height.
  markerSize: 12.5,
  // react:container/EdgeRenderer/MarkerDefinitions.tsx:19
  markerUnits: 'strokeWidth',
  // react:container/EdgeRenderer/MarkerDefinitions.tsx:21
  markerOrient: 'auto-start-reverse',
  // react:container/EdgeRenderer/MarkerSymbols.tsx:5
  markerStrokeWidth: 1,

  // react:additional-components/NodeResizer/NodeResizeControl.tsx:37. Width and height.
  resizeMinSize: 10,
  // react:additional-components/NodeResizer/NodeResizeControl.tsx:39. Width and height.
  resizeMaxSize: Number.MAX_VALUE,
  // react:additional-components/NodeResizer/NodeResizeControl.tsx:41
  resizeKeepAspectRatio: false,
  // react:additional-components/NodeResizer/NodeResizeControl.tsx:43
  resizeAutoScale: true,
} as const;
