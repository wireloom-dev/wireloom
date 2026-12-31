/*
 * How a node and an edge look, as an agent may say it. A style is untrusted input: it must not load anything, take an
 * element out of its place or cover the page. So the properties are named here, and a value has no more than colours,
 * numbers, words and the functions that make them.
 */
import { MarkerType, type FlowToolIssue, type JsonSchema, type JsonValue } from '../model/index.js';
import { deepFreeze } from './freeze.js';
import { modelSchemas } from './model-schemas.js';
import { pickProperties } from './schema-helpers.js';
import { toPointer } from './plain.js';
import { validateInput } from './validate-input.js';

const properties = [
  ...['background', 'backgroundColor', 'color', 'opacity', 'boxShadow', 'padding'],
  ...['border', 'borderColor', 'borderStyle', 'borderWidth', 'borderRadius'],
  ...['borderTop', 'borderRight', 'borderBottom', 'borderLeft'],
  ...['fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'letterSpacing', 'lineHeight'],
  ...['textAlign', 'textDecoration', 'textTransform'],
  ...['fill', 'fillOpacity', 'stroke', 'strokeOpacity', 'strokeWidth'],
  ...['strokeDasharray', 'strokeLinecap', 'strokeLinejoin'],
];
const allowed: ReadonlySet<string> = new Set(properties);
/** The variables of the style sheets of the library, such as `--xy-handle-background-color`. */
const variable = /^--(xy|wl)-[a-z0-9-]+$/;

const maxLength = 200;
/** No quote, no backslash, no semicolon and no address: all of them need another character. */
const plainText = /^[\w\s#%.,+\-*/()]*$/;
const functions: ReadonlySet<string> = new Set([
  ...['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix', 'light-dark'],
  ...['linear-gradient', 'radial-gradient', 'conic-gradient'],
  ...['repeating-linear-gradient', 'repeating-radial-gradient', 'repeating-conic-gradient'],
  ...['var', 'calc', 'min', 'max', 'clamp'],
]);

const style: JsonSchema = {
  type: ['object', 'null'],
  additionalProperties: { type: ['string', 'number', 'null'] },
  description:
    `The look: CSS properties in camel case and their values. Allowed: ${properties.join(', ')}, and the variables of the ` +
    'diagram, which start with --xy- or --wl-. No url(). A number is in pixels. null takes a property away.',
};
const marker: JsonSchema = {
  type: ['object', 'null'],
  properties: {
    type: { type: 'string', enum: Object.values(MarkerType), description: 'arrow is open, arrowclosed is filled.' },
    color: { type: 'string', description: 'A CSS colour.' },
    width: { type: 'number', minimum: 0, maximum: 200, description: 'The width, 12.5 by default.' },
    height: { type: 'number', minimum: 0, maximum: 200, description: 'The height, 12.5 by default.' },
    strokeWidth: { type: 'number', minimum: 0, maximum: 50, description: 'The width of its line, 1 by default.' },
  },
  required: ['type'],
  additionalProperties: false,
};
/**
 * The fields of a node and of an edge that are only about looks, as an agent may write them. A schema cannot say
 * everything: {@link lookIssues} checks the rest.
 */
export const lookSchemas: Readonly<Record<'node' | 'edge', Readonly<Record<string, JsonSchema>>>> = deepFreeze({
  node: { style },
  edge: {
    // The rules are the ones of a node. A model reads each description with every request, so these are short.
    style: {
      ...style,
      description:
        'The look of the line: stroke is its colour; strokeWidth, strokeDasharray and opacity work as in SVG. ' +
        'null takes a property away.',
    },
    labelStyle: { ...style, description: 'The look of the label, like style; fill is the colour of the text.' },
    labelShowBg: { type: 'boolean', description: 'Whether the label has a background, true by default.' },
    labelBgStyle: { ...style, description: 'The look of the background of the label, like style; fill is its colour.' },
    ...pickProperties(modelSchemas.Edge, ['labelBgPadding', 'labelBgBorderRadius', 'pathOptions']).properties,
    markerStart: { ...marker, description: 'An arrow head where the edge starts. null takes it away.' },
    markerEnd: { ...marker, description: 'An arrow head where the edge ends. null takes it away.' },
  },
});

function valueProblem(value: string): string | undefined {
  if (value.length > maxLength) return `must have at most ${String(maxLength)} characters`;
  for (const [, name = ''] of value.matchAll(/([\w-]*)\(/g)) {
    // Without a name it is a bracket of a calculation.
    if (name !== '' && !functions.has(name.toLowerCase())) return `must not use ${name}()`;
  }
  if (!plainText.test(value) || value.includes('/*'))
    return 'may hold only letters, digits, spaces and # % . , + - * / ( )';
  let open = 0;
  for (const letter of value) {
    open += letter === '(' ? 1 : letter === ')' ? -1 : 0;
    if (open < 0) break;
  }
  return open === 0 ? undefined : 'has a bracket without its other half';
}

/** `border-color` is `borderColor`. */
const camelCase = (name: string): string =>
  name.startsWith('--') ? name : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/**
 * What is wrong with how an agent wants an element to look. It looks only at the fields of {@link lookSchemas}, and
 * checks them in full, so a caller need not check them against the schema first.
 *
 * @param kind - whether it is a node or an edge
 * @param element - what the agent sent, or a part of it
 * @returns the issues, with paths from the element; empty when it may be drawn like this
 */
export function lookIssues(kind: 'node' | 'edge', element: object): FlowToolIssue[] {
  const issues: FlowToolIssue[] = [];
  for (const [field, schema] of Object.entries(lookSchemas[kind])) {
    const value: unknown = Object.hasOwn(element, field) ? Reflect.get(element, field) : undefined;
    if (value === undefined) continue;
    const checked = validateInput(schema, value);
    if (!checked.ok) {
      issues.push(...checked.issues.map(({ path, message }) => ({ path: toPointer([field]) + path, message })));
      continue;
    }
    const isStyle = typeof schema.additionalProperties === 'object';
    const isMarker = field === 'markerStart' || field === 'markerEnd';
    if (checked.value === null || !(isStyle || isMarker)) continue;
    for (const [name, part] of Object.entries(checked.value as Readonly<Record<string, JsonValue>>)) {
      const isKnown = !isStyle || allowed.has(camelCase(name)) || variable.test(name);
      const message = !isKnown
        ? 'is not a property an agent may set'
        : typeof part === 'string'
          ? valueProblem(part)
          : undefined;
      if (message !== undefined) issues.push({ path: toPointer([field, name]), message });
    }
  }
  return issues;
}
