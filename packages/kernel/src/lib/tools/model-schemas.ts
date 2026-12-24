/*
 * The data model as JSON Schema. `model-schemas.spec.ts` compares every schema with its kernel type.
 * The descriptions are read by a language model: they say what a value means and where it comes from.
 */
import { ConnectionLineType, MarkerType, Position, type JsonSchema } from '../model/index.js';
import { deepFreeze } from './freeze.js';

const string = (description: string): JsonSchema => ({ type: 'string', description });
const nullableString = (description: string): JsonSchema => ({ type: ['string', 'null'], description });
const number = (description: string): JsonSchema => ({ type: 'number', description });
const size = (description: string): JsonSchema => ({ type: 'number', minimum: 0, description });
const boolean = (description: string): JsonSchema => ({ type: 'boolean', description });
const oneOfValues = (values: Readonly<Record<string, string>>, description: string): JsonSchema => ({
  type: 'string',
  enum: Object.values(values),
  description,
});
const object = (
  properties: Readonly<Record<string, JsonSchema>>,
  required: readonly string[],
  description: string,
): JsonSchema => ({ type: 'object', properties, required, additionalProperties: false, description });
const pair = (description: string): JsonSchema => ({
  type: 'array',
  items: { type: 'number' },
  minItems: 2,
  maxItems: 2,
  description,
});
const list = (items: JsonSchema, description: string): JsonSchema => ({ type: 'array', items, description });

const style = (description: string): JsonSchema => ({
  anyOf: [{ type: 'string' }, { type: 'object', additionalProperties: { type: ['string', 'number', 'null'] } }],
  description: `${description}, as a CSS string or as an object of CSS properties.`,
});
const domAttributes: JsonSchema = {
  type: 'object',
  additionalProperties: { type: ['string', 'number', 'boolean', 'null'] },
  description: 'Extra HTML attributes for the element, by attribute name.',
};
const data = (description: string): JsonSchema => ({ type: 'object', additionalProperties: true, description });

const xyPosition = object(
  { x: number('Distance to the right, in flow units.'), y: number('Distance down, in flow units.') },
  ['x', 'y'],
  'A point. x grows to the right and y grows downwards.',
);

const rect = object(
  {
    x: number('The left side, in flow units.'),
    y: number('The top side, in flow units.'),
    width: size('The width, in flow units.'),
    height: size('The height, in flow units.'),
  },
  ['x', 'y', 'width', 'height'],
  'A rectangle: its top left corner and its size.',
);

const viewport = object(
  {
    x: number('How far the flow is moved to the right, in screen pixels.'),
    y: number('How far the flow is moved down, in screen pixels.'),
    zoom: {
      type: 'number',
      exclusiveMinimum: 0,
      description: 'The scale: 1 is the original size, 2 is twice as large.',
    },
  },
  ['x', 'y', 'zoom'],
  'Which part of the flow is shown, and how large.',
);

const connection = object(
  {
    source: string('The id of the node the connection starts at.'),
    target: string('The id of the node the connection ends at.'),
    sourceHandle: nullableString('The id of the handle it starts at, or null when the node has one without an id.'),
    targetHandle: nullableString('The id of the handle it ends at, or null when the node has one without an id.'),
  },
  ['source', 'target', 'sourceHandle', 'targetHandle'],
  'A link between two nodes that is not an edge yet.',
);

const side = (description: string) => oneOfValues(Position, description);

const nodeHandle = object(
  {
    id: nullableString('The id of the handle. Needed when a node has several handles of one type.'),
    type: { type: 'string', enum: ['source', 'target'], description: 'Whether connections start or end here.' },
    position: side('The side of the node it is on.'),
    x: number('The distance from the left side of the node.'),
    y: number('The distance from the top side of the node.'),
    width: size('The width of the handle.'),
    height: size('The height of the handle.'),
  },
  ['type', 'position', 'x', 'y'],
  'A point of a node where edges can be attached.',
);

const node = object(
  {
    id: string('The id of the node, unique among all nodes. Edges and children refer to it.'),
    type: string('The kind of node, which decides how it looks. Without it, "default".'),
    position: {
      ...xyPosition,
      description: 'Where the node is, in flow units. For a node with a parentId, measured from the parent.',
    },
    data: data('What the node holds. The application defines the fields; the built-in types show data.label.'),
    parentId: string('The id of the node this one is inside of. The parent must exist.'),
    width: size('A fixed width. Without it the content decides.'),
    height: size('A fixed height. Without it the content decides.'),
    initialWidth: size('The width assumed until the node has been measured.'),
    initialHeight: size('The height assumed until the node has been measured.'),
    measured: object(
      { width: size('The measured width.'), height: size('The measured height.') },
      [],
      'The size the node has on screen. The library writes it; do not set it.',
    ),
    selected: boolean('Whether the node is selected.'),
    hidden: boolean('Whether the node is left out of the picture.'),
    draggable: boolean('Whether the user can move the node.'),
    selectable: boolean('Whether the user can select the node.'),
    connectable: boolean('Whether the user can connect the node.'),
    deletable: boolean('Whether the user can delete the node.'),
    focusable: boolean('Whether the node can be reached with the keyboard.'),
    dragging: boolean('Whether the node is being moved right now. The library writes it; do not set it.'),
    resizing: boolean('Whether the node is being resized right now. The library writes it; do not set it.'),
    dragHandle: string('A CSS selector of the part of the node it can be moved by. Without it, the whole node.'),
    sourcePosition: side('The side where edges leave the node.'),
    targetPosition: side('The side where edges enter the node.'),
    zIndex: number('The stacking order: a node with a larger number is drawn above.'),
    extent: {
      anyOf: [
        { const: 'parent' },
        { type: 'array', items: pair('A corner, [x, y].'), minItems: 2, maxItems: 2 },
        { type: 'null' },
      ],
      description:
        'The area the node must stay in: "parent" for its parent, or the corners [[left, top], [right, bottom]].',
    },
    expandParent: boolean('Whether the parent grows when the node reaches its side.'),
    origin: pair(
      'The point of the node that position refers to: [0, 0] is the top left corner, [0.5, 0.5] the centre.',
    ),
    handles: list(nodeHandle, 'The handles, when they are known before the node is measured.'),
    ariaLabel: string('What a screen reader says for the node.'),
    ariaRole: string('The ARIA role of the element.'),
    style: style('The style of the element'),
    class: string('CSS classes of the element, separated by spaces.'),
    className: string('Another name for class.'),
    domAttributes,
  },
  ['id', 'position', 'data'],
  'A box of the diagram.',
);

const marker = (description: string): JsonSchema => ({
  anyOf: [
    { type: 'string' },
    object(
      {
        type: oneOfValues(MarkerType, 'The shape: an open arrow or a filled one.'),
        color: nullableString('A CSS colour, or null for the colour of the style sheet.'),
        width: size('The width.'),
        height: size('The height.'),
        markerUnits: string('The SVG attribute markerUnits.'),
        orient: string('The SVG attribute orient.'),
        strokeWidth: size('The width of its line.'),
      },
      ['type'],
      'An arrow head.',
    ),
  ],
  description: `${description}: an arrow head, or the id of an SVG marker of the application.`,
});

const builtInEdgeTypes = Object.values(ConnectionLineType).join(', ');

const edge = object(
  {
    id: string('The id of the edge, unique among all edges.'),
    source: string('The id of the node the edge starts at. The node must exist.'),
    target: string('The id of the node the edge ends at. The node must exist.'),
    sourceHandle: nullableString('The id of the handle it starts at, when the source node has several.'),
    targetHandle: nullableString('The id of the handle it ends at, when the target node has several.'),
    type: string(`The kind of edge, which decides its path. Built in: ${builtInEdgeTypes}. Without it, "default".`),
    label: { type: ['string', 'number'], description: 'The text on the edge.' },
    data: data('What the edge holds. The application defines the fields.'),
    selected: boolean('Whether the edge is selected.'),
    hidden: boolean('Whether the edge is left out of the picture.'),
    animated: boolean('Whether the line is drawn as moving dashes.'),
    selectable: boolean('Whether the user can select the edge.'),
    deletable: boolean('Whether the user can delete the edge.'),
    focusable: boolean('Whether the edge can be reached with the keyboard.'),
    reconnectable: {
      anyOf: [{ type: 'boolean' }, { type: 'string', enum: ['source', 'target'] }],
      description: 'Whether the user can move the ends of the edge to another node, or which end only.',
    },
    markerStart: marker('What is drawn at the start'),
    markerEnd: marker('What is drawn at the end'),
    zIndex: number('The stacking order: an edge with a larger number is drawn above.'),
    interactionWidth: size('The width of the invisible area around the line that reacts to the pointer.'),
    pathOptions: object(
      {
        offset: number('For step paths: how far the line goes straight before it turns.'),
        borderRadius: size('For smoothstep paths: the radius of the corners.'),
        stepPosition: number('For step paths: where the middle part is, from 0 at the source to 1 at the target.'),
        curvature: number('For bezier paths: how much the line bends.'),
        points: {
          ...list(xyPosition, 'Where the line goes between its two ends. The built-in types ignore it.'),
          maxItems: 1000,
        },
      },
      [],
      'Settings of the built-in path of the type.',
    ),
    labelStyle: style('The style of the label'),
    labelShowBg: boolean('Whether the label has a background.'),
    labelBgStyle: style('The style of the background of the label'),
    labelBgPadding: pair('The space around the label inside its background, [horizontal, vertical].'),
    labelBgBorderRadius: size('The corner radius of the background of the label.'),
    ariaLabel: string('What a screen reader says for the edge.'),
    ariaRole: string('The ARIA role of the element.'),
    style: style('The style of the line'),
    class: string('CSS classes of the element, separated by spaces.'),
    className: string('Another name for class.'),
    domAttributes,
  },
  ['id', 'source', 'target'],
  'A line between two nodes.',
);

const padding = (description: string): JsonSchema => ({ type: ['number', 'string'], description });

const fitViewOptions = object(
  {
    nodes: list(
      object({ id: string('The id of a node.') }, ['id'], 'One node to show.'),
      'The nodes to show. Without it, all of them.',
    ),
    includeHiddenNodes: boolean('Whether hidden nodes count.'),
    minZoom: { type: 'number', exclusiveMinimum: 0, description: 'The smallest zoom allowed for this change.' },
    maxZoom: { type: 'number', exclusiveMinimum: 0, description: 'The largest zoom allowed for this change.' },
    padding: {
      anyOf: [
        { type: ['number', 'string'] },
        object(
          {
            top: padding('Above the nodes.'),
            right: padding('To the right of the nodes.'),
            bottom: padding('Below the nodes.'),
            left: padding('To the left of the nodes.'),
            x: padding('To the left and the right, where the side itself is not given.'),
            y: padding('Above and below, where the side itself is not given.'),
          },
          [],
          'The space per side.',
        ),
      ],
      description: 'The space kept free around the nodes: pixels as a number or as "20px", or a share as "10%".',
    },
    duration: size('How long the change is animated, in milliseconds. Without it, the change is immediate.'),
    interpolate: {
      type: 'string',
      enum: ['smooth', 'linear'],
      description: 'How the animation moves: "smooth" zooms out on the way, "linear" does not.',
    },
  },
  [],
  'How to move and zoom so that nodes are in view.',
);

const flowDocument = object(
  {
    nodes: list(node, 'All nodes. A parent comes before its children.'),
    edges: list(edge, 'All edges.'),
    viewport,
  },
  ['nodes', 'edges', 'viewport'],
  'A whole diagram, as it is saved and loaded.',
);

/** The names of the types that have a schema. */
export type ModelSchemaName =
  'Node' | 'Edge' | 'Connection' | 'Viewport' | 'XYPosition' | 'Rect' | 'FitViewOptions' | 'FlowDocument';

/**
 * The data model as JSON Schema, by the name of the type: frozen plain objects, every property with a
 * description written for a model.
 *
 * A function has no schema, so `ease` is not in `FitViewOptions`, and `nodes` there takes ids only.
 *
 * @example
 * ```ts
 * const position = modelSchemas.XYPosition;
 * const newNode = makeOptional(pickProperties(modelSchemas.Node, ['id', 'type', 'position', 'data']), ['id']);
 * ```
 */
export const modelSchemas: Readonly<Record<ModelSchemaName, JsonSchema>> = deepFreeze({
  Node: node,
  Edge: edge,
  Connection: connection,
  Viewport: viewport,
  XYPosition: xyPosition,
  Rect: rect,
  FitViewOptions: fitViewOptions,
  FlowDocument: flowDocument,
});
