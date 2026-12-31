import {
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  PanOnScrollMode,
  SelectionMode,
  allowsMoreOf,
  defaultAriaLabelConfig,
  lookSchemas,
  lookSchemasOf,
  type JsonSchema,
} from '@wireloom/kernel';
import type { CanvasPart } from '@wireloom/core';
import type { AgentCode, AgentToolOptions } from '@wireloom/primitives/agent-tools';
import type {
  AgentBackground,
  AgentControls,
  AgentFunctionOption,
  AgentMiniMap,
  AgentOption,
  FullAgentOption,
} from './agent-settings';

/*
 * What an agent may set of a flow. A model reads these with every request, so each text is short, and a name that says
 * it all has none.
 */

type Schemas<Name extends PropertyKey> = Readonly<Record<Name, JsonSchema>>;

export const object = (properties: Schemas<string>, description?: string): JsonSchema => ({
  type: 'object',
  properties,
  additionalProperties: false,
  ...(description !== undefined && { description }),
});
const flag = (description?: string): JsonSchema => ({
  type: 'boolean',
  ...(description !== undefined && { description }),
});
const size = (minimum: number, maximum: number, description?: string): JsonSchema => ({
  type: 'number',
  minimum,
  maximum,
  ...(description !== undefined && { description }),
});
const oneOf = (values: readonly string[], description?: string): JsonSchema => ({
  type: 'string',
  enum: values,
  ...(description !== undefined && { description }),
});
/** One number, or one for each axis. */
const perAxis = (minimum: number, maximum: number, description: string): JsonSchema => ({
  type: ['number', 'array'],
  minimum,
  maximum,
  items: { type: 'number', minimum, maximum },
  minItems: 2,
  maxItems: 2,
  description: `${description} A number, or [x, y].`,
});
const pair: JsonSchema = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 };
const extent = (description: string): JsonSchema => ({
  type: 'array',
  items: pair,
  minItems: 2,
  maxItems: 2,
  description: `${description} [[left, top], [right, bottom]] in flow units.`,
});
const key = (description: string): JsonSchema => ({
  type: ['string', 'null'],
  minLength: 1,
  maxLength: 40,
  description: `${description} Such as Delete or Shift; null for none.`,
});

const color: JsonSchema = { type: 'string', description: 'A CSS colour, without url().' };
/** Whether a field holds a colour. A schema cannot say what a colour is, so its value is checked once more. */
export const isColor = (name: string): boolean => /color$/i.test(name);

const threshold = size(0, 100, 'Pixels the pointer moves before it is a drag.');

/** The options, by name. */
export const optionSchemas: Schemas<AgentOption> = {
  forceColorMode: oneOf(['light', 'dark'], 'Reset it to follow the page.'),
  defaultEdgeOptions: object(
    { type: { type: 'string' }, animated: flag(), zIndex: { type: 'integer' }, ...lookSchemas.edge },
    'What every edge has that does not set it itself. Only the named fields change.',
  ),
  defaultMarkerColor: color,
  connectionLineType: oneOf(Object.values(ConnectionLineType), 'The line while the user connects.'),
  connectionLineStyle: { ...lookSchemas.edge['style'], description: 'Its look, like the style of an edge.' },
  snapToGrid: flag(),
  snapGrid: { type: 'array', items: size(1, 1000), minItems: 2, maxItems: 2, description: 'The cell, [x, y].' },
  minZoom: size(0.01, 100),
  maxZoom: size(0.01, 100),
  panOnDrag: flag('Dragging the canvas moves it.'),
  panOnScroll: flag('The wheel moves the canvas instead of zooming.'),
  panOnScrollSpeed: size(0.01, 10),
  panOnScrollMode: oneOf(Object.values(PanOnScrollMode)),
  zoomOnScroll: flag(),
  zoomOnPinch: flag(),
  zoomOnDoubleClick: flag(),
  preventScrolling: flag('The page stays still while the wheel is over the diagram.'),
  autoPanOnNodeDrag: flag(),
  autoPanOnConnect: flag(),
  autoPanOnSelection: flag(),
  autoPanSpeed: size(0, 100),
  selectNodesOnDrag: flag(),
  selectionOnDrag: flag('Dragging the canvas draws a selection box. Set panOnDrag to false with it.'),
  selectionMode: oneOf(Object.values(SelectionMode), 'Whether the box has to hold a node whole.'),
  elevateNodesOnSelect: flag(),
  elevateEdgesOnSelect: flag(),
  zIndexMode: oneOf(['auto', 'basic', 'manual']),
  onlyRenderVisibleElements: flag('For very large diagrams.'),
  connectOnClick: flag('Two clicks on handles connect them.'),
  connectionRadius: size(0, 500),
  reconnectRadius: size(0, 500),
  paneDragThreshold: threshold,
  nodeDragThreshold: threshold,
  connectionDragThreshold: threshold,
  nodesDraggable: flag(),
  nodesConnectable: flag(),
  elementsSelectable: flag(),
  edgesReconnectable: flag('The ends of an edge can be dragged to another handle.'),
  connectionMode: oneOf(Object.values(ConnectionMode), 'strict: only a source to a target.'),
  nodeExtent: extent('Where nodes may be.'),
  translateExtent: extent('Where the view may be.'),
  deleteKeyCode: key('Deletes what is selected.'),
  selectionKeyCode: key('Held to draw a selection box.'),
  multiSelectionKeyCode: key('Held to add to the selection.'),
  panActivationKeyCode: key('Held to move the canvas.'),
  zoomActivationKeyCode: key('Held to zoom with the wheel.'),
};

const name = (description?: string): JsonSchema => ({
  type: 'string',
  maxLength: 200,
  ...(description !== undefined && { description }),
});
const full = lookSchemasOf('full').edge;

/** The options for an agent with full access, by name. */
export const fullOptionSchemas: Schemas<FullAgentOption | 'edgeRenderer'> = {
  edgeRenderer: oneOf(['svg', 'canvas', 'webgl'], 'What draws the edges. One that is not installed is refused.'),
  nodeOrigin: {
    ...pair,
    items: size(0, 1),
    description: 'The point of a node its position means: [0.5, 0.5] is the centre.',
  },
  keyScope: oneOf(['document', 'element'], 'Where keys are heard: everywhere, or with the focus in the diagram.'),
  nodesFocusable: flag(),
  edgesFocusable: flag(),
  disableKeyboardA11y: flag('Elements can no longer be selected and moved with the keyboard.'),
  autoPanOnNodeFocus: flag(),
  ariaLabelConfig: {
    type: 'object',
    additionalProperties: name(),
    description: `What a screen reader says. Names: ${Object.entries(defaultAriaLabelConfig)
      .flatMap(([key, value]) => (typeof value === 'string' ? [key] : []))
      .join(', ')}.`,
  },
  noDragClass: name('The class of an area that does not drag its node.'),
  noPanClass: name(),
  noWheelClass: name(),
  noKeyClass: name(),
  connectionLineContainerStyle: { ...full['style'], description: 'The look of the svg around the line.' },
  connectionLineClass: name(),
  connectionLineMarkerStart: full['markerStart'] ?? {},
  connectionLineMarkerEnd: full['markerEnd'] ?? {},
};

/** The options that are functions, and what each takes and returns. */
const signatures: Readonly<Record<AgentFunctionOption, string>> = {
  isValidConnection: '(connection) => boolean',
  beforeConnect: '(connection) => boolean, or the edge to add; also a promise',
  beforeReconnect: '(newEdge, oldEdge) => boolean, or the edge to use; also a promise',
  beforeDelete: '({ nodes, edges }) => boolean, or { nodes, edges } to delete only those; also a promise',
};
export const functionOptions = Object.keys(signatures) as AgentFunctionOption[];

/** Whether an agent has written a function for a setting. */
export const isCode = (value: unknown): value is AgentCode =>
  typeof value === 'object' && value !== null && typeof Reflect.get(value, 'code') === 'string';

const codeOf = (signature: string): JsonSchema => ({
  ...object({ code: { type: 'string', minLength: 1, maxLength: 10_000 } }, `JavaScript of a function: ${signature}`),
  required: ['code'],
});

const oneWay = (ways: readonly JsonSchema[]): JsonSchema => (ways.length === 1 ? { ...ways[0] } : { anyOf: [...ways] });

/** What gives the user more than before. The application is asked before an agent sets one of these. */
const permissions: ReadonlySet<string> = new Set<AgentOption>([
  'nodesDraggable',
  'nodesConnectable',
  'elementsSelectable',
  'edgesReconnectable',
  'connectionMode',
  'nodeExtent',
  'translateExtent',
  'deleteKeyCode',
  'selectionKeyCode',
  'multiSelectionKeyCode',
  'panActivationKeyCode',
  'zoomActivationKeyCode',
]);

/** Whether options allow the user something the application may have ruled out. */
export const allowsMore = (options: object = {}): boolean =>
  Object.entries(options).some(
    ([name, value]) =>
      (permissions.has(name) && value !== false && value !== null && value !== ConnectionMode.Strict) ||
      // It stands in for a rule of the application.
      functionOptions.some((option) => option === name) ||
      (name === 'defaultEdgeOptions' && allowsMoreOf([value as object])),
  );

const position = oneOf([
  ...['top-left', 'top-center', 'top-right', 'center-left', 'center-right'],
  ...['bottom-left', 'bottom-center', 'bottom-right'],
]);

/** The fields of each part, but `hidden` and the id of a background. */
export const partSchemas: {
  readonly background: Schemas<Exclude<keyof AgentBackground, 'id' | 'hidden' | 'patternClass'>>;
  readonly minimap: Schemas<Exclude<keyof AgentMiniMap, 'hidden' | 'nodeClass' | 'ariaLabel'>>;
  readonly controls: Schemas<Exclude<keyof AgentControls, 'hidden' | 'ariaLabel'>>;
} = {
  background: {
    variant: oneOf(Object.values(BackgroundVariant)),
    gap: perAxis(1, 10_000, 'The distance between the marks.'),
    size: size(0, 1000, 'The size of a dot or a cross.'),
    offset: perAxis(-10_000, 10_000, 'How far the pattern is moved.'),
    lineWidth: size(0, 100),
    color: { ...color, description: 'The colour of the pattern; transparent for none.' },
    bgColor: {
      ...color,
      description: 'The colour behind the pattern. Above another background use transparent, or it hides that one.',
    },
  },
  minimap: {
    position,
    width: size(20, 2000),
    height: size(20, 2000),
    pannable: flag('Dragging in it moves the view.'),
    zoomable: flag(),
    inversePan: flag(),
    zoomStep: size(0.01, 100),
    offsetScale: size(0, 1000, 'The space around the nodes.'),
    bgColor: color,
    nodeColor: color,
    nodeStrokeColor: color,
    nodeStrokeWidth: size(0, 100),
    nodeBorderRadius: size(0, 1000),
    maskColor: { ...color, description: 'The colour of what is outside the view.' },
    maskStrokeColor: color,
    maskStrokeWidth: size(0, 100),
    maskBorderRadius: size(0, 1000),
  },
  controls: {
    position,
    orientation: oneOf(['horizontal', 'vertical']),
    showZoom: flag(),
    showFitView: flag(),
    showInteractive: flag('The button that locks the diagram.'),
  },
};

/** How many backgrounds a flow may have. */
export const maxBackgrounds = 10;

/** The fields of each part for an agent with full access. */
const fullPartSchemas: Readonly<Record<CanvasPart, Schemas<string>>> = {
  background: { patternClass: name('A CSS class for the pattern.') },
  minimap: { nodeClass: name('A CSS class for the nodes.'), ariaLabel: name() },
  controls: { ariaLabel: name() },
};

/** Every field a part may have been given. */
export const partFields = (part: CanvasPart): string[] =>
  Object.keys({ ...partSchemas[part], ...fullPartSchemas[part] });

/** How a model is told about the functions it may choose from. */
const namedIn = (functions: Readonly<Record<string, { readonly description: string }>>): string =>
  Object.entries(functions)
    .map(([key, { description }]) => `${key}: ${description}`)
    .join(' ');

/** What a flow lets an agent set: everything there is to say about it, for the tool and for the check. */
export interface SettingRules {
  /** The options by name. */
  readonly options: Schemas<string>;
  /** The input of `flow.setSettings`. */
  readonly schema: JsonSchema;
}

/**
 * The rules for the options of `withAgentTools()`.
 *
 * @param given - how much the application trusts the agent, and which functions it offers
 * @param takesCode - whether an agent may write functions
 */
export function settingRules({ access, functions = {} }: AgentToolOptions, takesCode: boolean): SettingRules {
  const isFull = access === 'full';
  const options: Schemas<string> = {
    ...optionSchemas,
    ...(isFull && {
      ...fullOptionSchemas,
      defaultEdgeOptions: {
        ...optionSchemas.defaultEdgeOptions,
        properties: { ...optionSchemas.defaultEdgeOptions.properties, ...full },
      },
      connectionLineStyle: { ...full['style'], description: 'Its look, like the style of an edge.' },
    }),
    ...Object.fromEntries(
      functionOptions.flatMap((option) =>
        functions[option] || takesCode
          ? [
              [
                option,
                oneWay([
                  ...(functions[option]
                    ? [oneOf(Object.keys(functions[option]), `A rule by its name. ${namedIn(functions[option])}`)]
                    : []),
                  ...(takesCode ? [codeOf(signatures[option])] : []),
                ]),
              ],
            ]
          : [],
      ),
    ),
  };
  const partOf = (part: CanvasPart, more: Schemas<string> = {}): JsonSchema => {
    const fields: Record<string, JsonSchema> = { ...partSchemas[part], ...(isFull && fullPartSchemas[part]) };
    for (const field of part === 'minimap' ? (['nodeColor', 'nodeStrokeColor', 'nodeClass'] as const) : []) {
      const named = functions[field];
      const known = fields[field];
      if (named) {
        const text = `${known?.description ?? ''} Or one of these by its name: ${namedIn(named)}`.trim();
        fields[field] = known ? { ...known, description: text } : oneOf(Object.keys(named), text);
      }
      if (takesCode) fields[field] = oneWay([fields[field] ?? [], codeOf('(node) => string')].flat());
    }
    return object({ ...more, hidden: flag(), ...fields });
  };
  const schema = object({
    options: object(options, 'How the diagram behaves.'),
    backgrounds: {
      type: 'array',
      items: partOf('background', {
        id: { type: 'string', maxLength: 40, description: 'Which one. Without it the first; a new id adds one.' },
      }),
      minItems: 1,
      maxItems: maxBackgrounds,
      description: 'The canvas behind the nodes. Several lie on top of each other.',
    },
    minimap: partOf('minimap'),
    controls: partOf('controls'),
    reset: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 80,
      description:
        'What goes back to how the application has it, before the rest is set: names of options, or options, backgrounds, ' +
        'minimap, controls, all.',
    },
  });
  return { options, schema };
}
