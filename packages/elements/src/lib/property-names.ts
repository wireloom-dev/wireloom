import type { WireloomElementProperties } from './types';

/** A property that is no attribute: an array, an object or a function. */
const PROPERTY = false;
/** One with an attribute as well: a text, a number, or a switch. */
const ATTRIBUTE = true;

/** Every property of the element. The compiler rejects this list when one is missing. */
const names = {
  nodes: PROPERTY,
  edges: PROPERTY,
  defaultNodes: PROPERTY,
  defaultEdges: PROPERTY,
  nodeTypes: PROPERTY,
  edgeTypes: PROPERTY,
  connectionLineComponent: PROPERTY,
  attributionPosition: ATTRIBUTE,
  proOptions: PROPERTY,
  forceColorMode: ATTRIBUTE,
  connectionLineStyle: PROPERTY,
  connectionLineContainerStyle: PROPERTY,
  connectionLineClass: ATTRIBUTE,
  connectionLineMarkerStart: PROPERTY,
  connectionLineMarkerEnd: PROPERTY,
  viewport: PROPERTY,
  controlled: ATTRIBUTE,
  debug: ATTRIBUTE,
  width: ATTRIBUTE,
  height: ATTRIBUTE,
  nodeOrigin: PROPERTY,
  nodeExtent: PROPERTY,
  elevateNodesOnSelect: ATTRIBUTE,
  zIndexMode: ATTRIBUTE,
  onlyRenderVisibleElements: ATTRIBUTE,
  defaultEdgeOptions: PROPERTY,
  elevateEdgesOnSelect: ATTRIBUTE,
  defaultMarkerColor: ATTRIBUTE,
  defaultViewport: PROPERTY,
  minZoom: ATTRIBUTE,
  maxZoom: ATTRIBUTE,
  translateExtent: PROPERTY,
  panOnDrag: PROPERTY,
  panOnScroll: ATTRIBUTE,
  panOnScrollSpeed: ATTRIBUTE,
  panOnScrollMode: ATTRIBUTE,
  zoomOnScroll: ATTRIBUTE,
  zoomOnPinch: ATTRIBUTE,
  zoomOnDoubleClick: ATTRIBUTE,
  preventScrolling: ATTRIBUTE,
  paneDragThreshold: ATTRIBUTE,
  noWheelClass: ATTRIBUTE,
  noPanClass: ATTRIBUTE,
  noDragClass: ATTRIBUTE,
  noKeyClass: ATTRIBUTE,
  nodesDraggable: ATTRIBUTE,
  nodeDragThreshold: ATTRIBUTE,
  snapToGrid: ATTRIBUTE,
  snapGrid: PROPERTY,
  autoPanOnNodeDrag: ATTRIBUTE,
  autoPanSpeed: ATTRIBUTE,
  selectNodesOnDrag: ATTRIBUTE,
  edgesReconnectable: ATTRIBUTE,
  reconnectRadius: ATTRIBUTE,
  nodesConnectable: ATTRIBUTE,
  connectionMode: ATTRIBUTE,
  connectionRadius: ATTRIBUTE,
  connectionDragThreshold: ATTRIBUTE,
  connectOnClick: ATTRIBUTE,
  autoPanOnConnect: ATTRIBUTE,
  connectionLineType: ATTRIBUTE,
  isValidConnection: PROPERTY,
  beforeConnect: PROPERTY,
  beforeReconnect: PROPERTY,
  beforeDelete: PROPERTY,
  elementsSelectable: ATTRIBUTE,
  selectionOnDrag: ATTRIBUTE,
  selectionMode: ATTRIBUTE,
  autoPanOnSelection: ATTRIBUTE,
  deleteKeyCode: ATTRIBUTE,
  selectionKeyCode: ATTRIBUTE,
  multiSelectionKeyCode: ATTRIBUTE,
  panActivationKeyCode: ATTRIBUTE,
  zoomActivationKeyCode: ATTRIBUTE,
  keyScope: ATTRIBUTE,
  nodesFocusable: ATTRIBUTE,
  edgesFocusable: ATTRIBUTE,
  disableKeyboardA11y: ATTRIBUTE,
  ariaLabelConfig: PROPERTY,
  autoPanOnNodeFocus: ATTRIBUTE,
  fitView: ATTRIBUTE,
  fitViewOptions: PROPERTY,
} satisfies Record<keyof WireloomElementProperties, boolean>;

/** The name of a property. */
export type PropertyName = keyof typeof names;

/** The names of all properties. */
export const propertyNames = Object.keys(names) as readonly PropertyName[];

/** The property of each attribute. HTML has no capitals, so `minZoom` is `min-zoom`. */
export const propertyOf: ReadonlyMap<string, PropertyName> = new Map(
  propertyNames
    .filter((name) => names[name])
    .map((name) => [name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), name]),
);
