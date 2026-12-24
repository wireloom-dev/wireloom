// What a scenario can set, as plain data, so that both applications and a recording understand it. The names are the
// ones of React Flow. Types are written here and not imported: this directory belongs to neither library.

export interface XY {
  readonly x: number;
  readonly y: number;
}

export type Extent = [[number, number], [number, number]];

export interface FitSettings {
  readonly padding?: number;
  readonly minZoom?: number;
  readonly maxZoom?: number;
  readonly includeHiddenNodes?: boolean;
  readonly nodes?: { id: string }[];
}

/** The options of a flow a scenario may use. One that is missing has the default of the library. */
export interface FlowSettings {
  readonly defaultViewport?: { x: number; y: number; zoom: number };
  readonly minZoom?: number;
  readonly maxZoom?: number;
  readonly translateExtent?: Extent;
  readonly panOnDrag?: boolean | number[];
  readonly panOnScroll?: boolean;
  readonly panOnScrollSpeed?: number;
  readonly panOnScrollMode?: 'free' | 'vertical' | 'horizontal';
  readonly zoomOnScroll?: boolean;
  readonly zoomOnPinch?: boolean;
  readonly zoomOnDoubleClick?: boolean;
  readonly preventScrolling?: boolean;
  readonly paneDragThreshold?: number;
  readonly nodeOrigin?: [number, number];
  readonly nodeExtent?: Extent;
  readonly nodesDraggable?: boolean;
  readonly nodeDragThreshold?: number;
  readonly snapToGrid?: boolean;
  readonly snapGrid?: [number, number];
  readonly autoPanOnNodeDrag?: boolean;
  readonly autoPanOnConnect?: boolean;
  readonly autoPanOnSelection?: boolean;
  readonly autoPanOnNodeFocus?: boolean;
  readonly autoPanSpeed?: number;
  readonly selectNodesOnDrag?: boolean;
  readonly elevateNodesOnSelect?: boolean;
  readonly edgesReconnectable?: boolean;
  readonly reconnectRadius?: number;
  readonly nodesConnectable?: boolean;
  readonly connectionMode?: 'strict' | 'loose';
  readonly connectionRadius?: number;
  readonly connectionDragThreshold?: number;
  readonly connectOnClick?: boolean;
  readonly elementsSelectable?: boolean;
  readonly selectionOnDrag?: boolean;
  readonly selectionMode?: 'partial' | 'full';
  readonly deleteKeyCode?: string | string[] | null;
  readonly selectionKeyCode?: string | string[] | null;
  readonly multiSelectionKeyCode?: string | string[] | null;
  readonly panActivationKeyCode?: string | string[] | null;
  readonly zoomActivationKeyCode?: string | string[] | null;
  readonly nodesFocusable?: boolean;
  readonly edgesFocusable?: boolean;
  readonly disableKeyboardA11y?: boolean;
  readonly fitView?: boolean;
  readonly fitViewOptions?: FitSettings;
}

export interface ResizerSettings {
  readonly minWidth?: number;
  readonly minHeight?: number;
  readonly maxWidth?: number;
  readonly maxHeight?: number;
  readonly keepAspectRatio?: boolean;
}

export interface MiniMapSettings {
  readonly pannable?: boolean;
  readonly zoomable?: boolean;
  readonly inversePan?: boolean;
  readonly zoomStep?: number;
}

/** Which connections are allowed, by name: a function cannot be part of a scenario. */
export type ConnectionRule = 'all' | 'none' | 'only-to-c';

/** Everything a scenario can set. */
export interface Settings {
  readonly flow?: FlowSettings;
  readonly rule?: ConnectionRule;
  readonly resizer?: ResizerSettings;
  readonly minimap?: MiniMapSettings;
}

/** The second one over the first, one option at a time. */
export function mergeSettings(base: Settings, over: Settings): Settings {
  return {
    ...base,
    ...over,
    flow: { ...base.flow, ...over.flow },
    resizer: { ...base.resizer, ...over.resizer },
    minimap: { ...base.minimap, ...over.minimap },
  };
}

/** The function behind a rule; none for the rule everybody has without asking for one. */
export function connectionCheck(
  rule: ConnectionRule | undefined,
): ((connection: { target: string }) => boolean) | undefined {
  if (rule === 'none') return () => false;
  if (rule === 'only-to-c') return ({ target }) => target === 'c';
  return undefined;
}
