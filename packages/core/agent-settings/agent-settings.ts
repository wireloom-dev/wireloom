import type { BackgroundVariant, PanelPosition } from '@wireloom/kernel';
import type { EdgeRendererName, FlowOptionValues, SkippedElement } from '@wireloom/primitives';
import type { AgentCode, AgentFunctions } from '@wireloom/primitives/agent-tools';

/**
 * The options of a flow an agent may set. {@link FullAgentOption} has those that need full access. The others are read
 * only once, or say how the application itself works.
 */
export type AgentOption =
  | 'forceColorMode'
  | 'defaultEdgeOptions'
  | 'defaultMarkerColor'
  | 'connectionLineType'
  | 'connectionLineStyle'
  | 'snapToGrid'
  | 'snapGrid'
  | 'minZoom'
  | 'maxZoom'
  | 'panOnDrag'
  | 'panOnScroll'
  | 'panOnScrollSpeed'
  | 'panOnScrollMode'
  | 'zoomOnScroll'
  | 'zoomOnPinch'
  | 'zoomOnDoubleClick'
  | 'preventScrolling'
  | 'autoPanOnNodeDrag'
  | 'autoPanOnConnect'
  | 'autoPanOnSelection'
  | 'autoPanSpeed'
  | 'selectNodesOnDrag'
  | 'selectionOnDrag'
  | 'selectionMode'
  | 'elevateNodesOnSelect'
  | 'elevateEdgesOnSelect'
  | 'zIndexMode'
  | 'onlyRenderVisibleElements'
  | 'connectOnClick'
  | 'connectionRadius'
  | 'reconnectRadius'
  | 'paneDragThreshold'
  | 'nodeDragThreshold'
  | 'connectionDragThreshold'
  | 'nodesDraggable'
  | 'nodesConnectable'
  | 'elementsSelectable'
  | 'edgesReconnectable'
  | 'connectionMode'
  | 'nodeExtent'
  | 'translateExtent'
  | 'deleteKeyCode'
  | 'selectionKeyCode'
  | 'multiSelectionKeyCode'
  | 'panActivationKeyCode'
  | 'zoomActivationKeyCode';

/** The options an agent may set besides, when `withAgentTools()` has `access: 'full'`. */
export type FullAgentOption =
  | 'nodeOrigin'
  | 'keyScope'
  | 'nodesFocusable'
  | 'edgesFocusable'
  | 'disableKeyboardA11y'
  | 'autoPanOnNodeFocus'
  | 'ariaLabelConfig'
  | 'noDragClass'
  | 'noPanClass'
  | 'noWheelClass'
  | 'noKeyClass'
  | 'connectionLineContainerStyle'
  | 'connectionLineClass'
  | 'connectionLineMarkerStart'
  | 'connectionLineMarkerEnd';

/**
 * The options that are functions. An agent names one of the option `functions` of `withAgentTools()`, or writes one with
 * `withAgentCode()`.
 */
export type AgentFunctionOption = Extract<keyof AgentFunctions, keyof FlowOptionValues>;

/** The options as an agent sets them, by the names of the inputs of `<wire-loom>`. */
export type AgentOptions = Partial<Pick<FlowOptionValues, AgentOption | FullAgentOption>> &
  Partial<Readonly<Record<AgentFunctionOption, string | AgentCode>>> & {
    /** What draws the edges. It needs full access, and a renderer of `@wireloom/renderers`. */
    readonly edgeRenderer?: EdgeRendererName;
  };

/** Whether a part is shown. */
interface Hideable {
  /** `true` hides the part, `false` shows it again. */
  readonly hidden?: boolean;
}

/** What may be set of a background. The names are the inputs of `<wl-background>`. */
export interface AgentBackground extends Hideable {
  /** Which background, when there are several. Without it the first one. */
  readonly id?: string;
  /** A class for the pattern. With full access. */
  readonly patternClass?: string;
  /** The pattern: `dots`, `lines` or `cross`. */
  readonly variant?: BackgroundVariant;
  /** The distance between the marks, for both axes or for each. */
  readonly gap?: number | [number, number];
  /** The size of a dot or a cross. */
  readonly size?: number;
  /** How far the pattern is moved, for both axes or for each. */
  readonly offset?: number | [number, number];
  /** The width of the lines. */
  readonly lineWidth?: number;
  /** The colour of the pattern. */
  readonly color?: string;
  /** The colour behind the pattern. */
  readonly bgColor?: string;
}

/** What may be set of the minimap. The names are the inputs of `<wl-minimap>`. */
export interface AgentMiniMap extends Hideable {
  /** The class of the nodes, or the name of a function. With full access any class. */
  readonly nodeClass?: string | AgentCode;
  /** What a screen reader says for it. With full access. */
  readonly ariaLabel?: string;
  /** The side or corner it is at. */
  readonly position?: PanelPosition;
  /** The width in pixels. */
  readonly width?: number;
  /** The height in pixels. */
  readonly height?: number;
  /** Whether dragging in it moves the view. */
  readonly pannable?: boolean;
  /** Whether the wheel zooms the flow over it. */
  readonly zoomable?: boolean;
  /** Whether dragging moves the other way. */
  readonly inversePan?: boolean;
  /** How much one step of the wheel zooms. */
  readonly zoomStep?: number;
  /** The space around the nodes, in pixels of the minimap. */
  readonly offsetScale?: number;
  /** The colour of the background. */
  readonly bgColor?: string;
  /** The colour of the nodes, or the name of a function. */
  readonly nodeColor?: string | AgentCode;
  /** The colour of the border of the nodes, or the name of a function. */
  readonly nodeStrokeColor?: string | AgentCode;
  /** The width of the border of the nodes. */
  readonly nodeStrokeWidth?: number;
  /** The radius of the corners of the nodes. */
  readonly nodeBorderRadius?: number;
  /** The colour of the part that is not visible. */
  readonly maskColor?: string;
  /** The colour of the border of the visible part. */
  readonly maskStrokeColor?: string;
  /** The width of the border of the visible part. */
  readonly maskStrokeWidth?: number;
  /** The radius of the corners of the visible part. */
  readonly maskBorderRadius?: number;
}

/** What may be set of the controls. The names are the inputs of `<wl-controls>`. */
export interface AgentControls extends Hideable {
  /** What a screen reader says for them. With full access. */
  readonly ariaLabel?: string;
  /** The side or corner they are at. */
  readonly position?: PanelPosition;
  /** How the buttons are arranged. */
  readonly orientation?: 'horizontal' | 'vertical';
  /** Whether there are buttons to zoom. */
  readonly showZoom?: boolean;
  /** Whether there is a button to fit the view. */
  readonly showFitView?: boolean;
  /** Whether there is a button that locks the diagram. */
  readonly showInteractive?: boolean;
}

/** What has been set of a flow, on top of what the application says in its template. Plain data, so it can be saved. */
export interface AgentSettings {
  /** The options, by the names of the inputs of `<wire-loom>`. */
  readonly options?: AgentOptions;
  /** The backgrounds. One that does not exist is added. */
  readonly backgrounds?: readonly AgentBackground[];
  /** The minimap. It is added when there is none. */
  readonly minimap?: AgentMiniMap;
  /** The buttons to zoom, fit and lock. They are added when there are none. */
  readonly controls?: AgentControls;
}

/** A change of the settings: only what is named changes. */
export interface AgentSettingsChange extends AgentSettings {
  /**
   * What goes back to what the application says, before the rest is set: names of options, `options`, `backgrounds`,
   * `minimap`, `controls` or `all`.
   */
  readonly reset?: readonly string[];
}

/** What a change did. It is done whole or not at all. */
export interface AgentSettingsResult {
  /** What was set or reset, such as `minZoom` or `backgrounds`. */
  readonly changed: string[];
  /** Why nothing was changed: the place in the input, and what is wrong there. */
  readonly skipped: SkippedElement[];
}

/** What is set at the moment, by the application or an agent. */
export interface CurrentSettings {
  /** The value of each option an agent may set. */
  readonly options: object;
  /** The backgrounds on the page, in their order. */
  readonly backgrounds: object[];
  /** The minimap, or `null` when there is none. */
  readonly minimap: object | null;
  /** The controls, or `null` when there are none. */
  readonly controls: object | null;
  /** What an agent has changed. */
  readonly changed: string[];
}
