import { describe, expect, it } from 'vitest';

import type {
  Connection,
  Edge,
  FitViewOptions,
  JsonSchema,
  JsonValue,
  Node,
  Rect,
  Viewport,
  XYPosition,
} from '../model/index.js';
import { savedFlow } from '../testing/react-flow-to-object.js';
import * as barrel from './index.js';
import {
  arrayOf,
  makeOptional,
  modelSchemas,
  pickProperties,
  toolRefusal,
  toolResult,
  validateInput,
  validateSchema,
  type ModelSchemaName,
} from './index.js';

/*
 * The comparison of the schemas with the kernel types has two halves around the tables below. `ShapeOf<Node>`
 * works the shape out of the type, so a field that is added, removed, renamed, retyped or made optional in the
 * kernel no longer compiles here (`pnpm typecheck`). `shapeOf(schema)` works it out of the schema, so a change
 * there fails the test.
 */

type RequiredKeys<Type> = {
  [Key in keyof Type]-?: Partial<Pick<Type, Key>> extends Pick<Type, Key> ? never : Key;
}[keyof Type];
// `{}` would accept every field, so a shape without fields says that there are none.
type Fields<Type, Keys extends keyof Type> = [Keys] extends [never]
  ? Record<string, never>
  : { [Key in Keys]-?: ShapeOf<Exclude<Type[Key], undefined>> };
type FieldsOf<Type> = {
  required: Fields<Type, RequiredKeys<Type>>;
  optional: Fields<Type, Exclude<keyof Type, RequiredKeys<Type>>>;
};
type StringShape<Text extends string> = [Text] extends [never]
  ? unknown
  : // Also true for a pattern such as `${number}px`, which the subset cannot express.
    Record<'-', 1> extends Record<Text, 1>
    ? { string: true }
    : { values: Record<Text, true> };
type ObjectShape<Type> = [Type] extends [never]
  ? unknown
  : Type extends readonly [infer First, infer Second]
    ? { pair: ShapeOf<First | Second> }
    : Type extends readonly (infer Item)[]
      ? { list: ShapeOf<Item> }
      : string extends keyof Type
        ? { map: ShapeOf<Type[keyof Type]> }
        : { fields: FieldsOf<Type> };
/** What a value may be: one key for each kind of value. */
type ShapeOf<Type> = unknown extends Type
  ? { any: true }
  : StringShape<Extract<Type, string>> &
      ([Extract<Type, number>] extends [never] ? unknown : { number: true }) &
      ([Extract<Type, boolean>] extends [never] ? unknown : { boolean: true }) &
      ([Extract<Type, null>] extends [never] ? unknown : { null: true }) &
      ObjectShape<Extract<Type, object>>;

function shapeOf(schema: JsonSchema): object {
  if (schema.anyOf) return Object.assign({}, ...schema.anyOf.map(shapeOf)) as object;
  const values = schema.enum ?? (schema.const === undefined ? undefined : [schema.const]);
  if (values)
    return {
      values: Object.fromEntries(
        values.map((value) => [typeof value === 'string' ? value : JSON.stringify(value), true]),
      ),
    };
  if (!schema.type) return { any: true };
  const kinds = typeof schema.type === 'string' ? [schema.type] : schema.type;
  return Object.fromEntries(
    kinds.map((kind): [string, unknown] => {
      if (kind === 'array') {
        const isPair = schema.minItems === 2 && schema.maxItems === 2;
        return [isPair ? 'pair' : 'list', shapeOf(schema.items ?? {})];
      }
      if (kind !== 'object') return [kind, true];
      const { properties = {}, required = [], additionalProperties: rest } = schema;
      if (rest !== false) return ['map', typeof rest === 'object' ? shapeOf(rest) : { any: true }];
      const fields = Object.entries(properties).map(([name, child]): [string, object] => [name, shapeOf(child)]);
      return [
        'fields',
        {
          required: Object.fromEntries(fields.filter(([name]) => required.includes(name))),
          optional: Object.fromEntries(fields.filter(([name]) => !required.includes(name))),
        },
      ];
    }),
  );
}

const string = { string: true } as const;
const number = { number: true } as const;
const boolean = { boolean: true } as const;
const nullableString = { string: true, null: true } as const;
const pair = { pair: number } as const;
const free = { map: { any: true } } as const;
const side = { values: { left: true, top: true, right: true, bottom: true } } as const;
const style = { string: true, map: { string: true, number: true, null: true } } as const;
const domAttributes = { map: { string: true, number: true, boolean: true, null: true } } as const;

const xyPosition: ShapeOf<XYPosition> = { fields: { required: { x: number, y: number }, optional: {} } };
const rect: ShapeOf<Rect> = {
  fields: { required: { x: number, y: number, width: number, height: number }, optional: {} },
};
const viewport: ShapeOf<Viewport> = { fields: { required: { x: number, y: number, zoom: number }, optional: {} } };
const connection: ShapeOf<Connection> = {
  fields: {
    required: { source: string, target: string, sourceHandle: nullableString, targetHandle: nullableString },
    optional: {},
  },
};
const node: ShapeOf<Node> = {
  fields: {
    required: { id: string, position: xyPosition, data: free },
    optional: {
      type: string,
      sourcePosition: side,
      targetPosition: side,
      hidden: boolean,
      selected: boolean,
      dragging: boolean,
      draggable: boolean,
      selectable: boolean,
      connectable: boolean,
      deletable: boolean,
      dragHandle: string,
      width: number,
      height: number,
      initialWidth: number,
      initialHeight: number,
      parentId: string,
      zIndex: number,
      extent: { values: { parent: true }, null: true, pair },
      expandParent: boolean,
      ariaLabel: string,
      origin: pair,
      handles: {
        list: {
          fields: {
            required: { type: { values: { source: true, target: true } }, position: side, x: number, y: number },
            optional: { id: nullableString, width: number, height: number },
          },
        },
      },
      measured: { fields: { required: {}, optional: { width: number, height: number } } },
      resizing: boolean,
      style,
      class: string,
      className: string,
      focusable: boolean,
      ariaRole: string,
      domAttributes,
    },
  },
};
const marker: ShapeOf<Exclude<Edge['markerEnd'], undefined>> = {
  string: true,
  fields: {
    required: { type: { values: { arrow: true, arrowclosed: true } } },
    optional: {
      color: nullableString,
      width: number,
      height: number,
      markerUnits: string,
      orient: string,
      strokeWidth: number,
    },
  },
};
const edge: ShapeOf<Edge> = {
  fields: {
    required: { id: string, source: string, target: string },
    optional: {
      type: string,
      sourceHandle: nullableString,
      targetHandle: nullableString,
      animated: boolean,
      hidden: boolean,
      deletable: boolean,
      selectable: boolean,
      data: free,
      selected: boolean,
      markerStart: marker,
      markerEnd: marker,
      zIndex: number,
      ariaLabel: string,
      interactionWidth: number,
      label: { string: true, number: true },
      labelStyle: style,
      labelShowBg: boolean,
      labelBgStyle: style,
      labelBgPadding: pair,
      labelBgBorderRadius: number,
      style,
      class: string,
      className: string,
      reconnectable: { boolean: true, values: { source: true, target: true } },
      focusable: boolean,
      ariaRole: string,
      domAttributes,
      pathOptions: {
        fields: {
          required: {},
          optional: {
            offset: number,
            borderRadius: number,
            stepPosition: number,
            curvature: number,
            points: { list: { fields: { required: { x: number, y: number }, optional: {} } } },
          },
        },
      },
    },
  },
};
const space = { string: true, number: true } as const;
// `ease` is a function. `nodes` also takes whole nodes in the type, and only what identifies them in the schema.
const fitViewOptions: ShapeOf<Omit<FitViewOptions, 'ease' | 'nodes'> & { nodes?: { id: string }[] }> = {
  fields: {
    required: {},
    optional: {
      nodes: { list: { fields: { required: { id: string }, optional: {} } } },
      includeHiddenNodes: boolean,
      minZoom: number,
      maxZoom: number,
      duration: number,
      interpolate: { values: { smooth: true, linear: true } },
      padding: {
        ...space,
        fields: {
          required: {},
          optional: { top: space, right: space, bottom: space, left: space, x: space, y: space },
        },
      },
    },
  },
};
const flowDocument: ShapeOf<{ nodes: Node[]; edges: Edge[]; viewport: Viewport }> = {
  fields: { required: { nodes: { list: node }, edges: { list: edge }, viewport }, optional: {} },
};

/** Every schema below a schema, with its path. */
function* schemasIn(schema: JsonSchema, path = ''): Generator<[string, JsonSchema]> {
  yield [path, schema];
  for (const [name, child] of Object.entries(schema.properties ?? {})) yield* schemasIn(child, `${path}/${name}`);
  for (const child of schema.anyOf ?? []) yield* schemasIn(child, `${path}|`);
  if (schema.items) yield* schemasIn(schema.items, `${path}[]`);
}

describe('modelSchemas', () => {
  it.each<[ModelSchemaName, object]>([
    ['Node', node],
    ['Edge', edge],
    ['Connection', connection],
    ['Viewport', viewport],
    ['XYPosition', xyPosition],
    ['Rect', rect],
    ['FitViewOptions', fitViewOptions],
    ['FlowDocument', flowDocument],
  ])('has the fields, the types and the required properties of %s', (name, shape) => {
    expect(shapeOf(modelSchemas[name])).toEqual(shape);
  });

  it('is compared in a way that sees a field, a type or a requirement change in the kernel', () => {
    const id = { required: { id: string }, optional: {} };
    // @ts-expect-error: a field the type does not have
    const extra: ShapeOf<{ id: string }> = { fields: { ...id, optional: { name: string } } };
    // @ts-expect-error: a field that is missing
    const missing: ShapeOf<{ id: string; name?: string }> = { fields: { required: { id: string }, optional: {} } };
    // @ts-expect-error: another type
    const retyped: ShapeOf<{ id: number }> = { fields: { required: { id: string }, optional: {} } };
    // @ts-expect-error: no longer required
    const loosened: ShapeOf<{ id?: string }> = { fields: { required: { id: string }, optional: {} } };
    expect([extra, missing, retyped, loosened]).toHaveLength(4);
  });

  it('is compared in a way that sees a field, a type or a requirement change in the schema', () => {
    const { properties = {}, required = [] } = modelSchemas.Node;
    const { zIndex, ...others } = properties;
    const changed: JsonSchema[] = [
      { ...modelSchemas.Node, properties: others },
      { ...modelSchemas.Node, properties: { ...properties, extra: { type: 'string' } } },
      { ...modelSchemas.Node, properties: { ...properties, zIndex: { ...zIndex, type: 'string' } } },
      { ...modelSchemas.Node, required: required.filter((name) => name !== 'data') },
    ];
    for (const schema of changed) expect(shapeOf(schema)).not.toEqual(node);
  });

  it('describes every property', () => {
    for (const [name, schema] of Object.entries(modelSchemas)) {
      for (const [path, { properties = {} }] of schemasIn(schema, name)) {
        for (const [property, { description }] of Object.entries(properties)) {
          expect(description, `${path}/${property}`).toMatch(/^.{8,}[.]$/);
        }
      }
    }
  });

  it('is frozen, plain and supported by the validator', () => {
    expect(Object.isFrozen(modelSchemas)).toBe(true);
    for (const schema of Object.values(modelSchemas)) {
      for (const [path, part] of schemasIn(schema)) {
        expect(Object.isFrozen(part) && Object.isFrozen(part.properties ?? part), path).toBe(true);
      }
      expect(JSON.parse(JSON.stringify(schema))).toEqual(schema);
      expect(validateSchema(schema)).toEqual([]);
    }
  });

  it('accepts a flow that React Flow saved, unchanged', () => {
    expect(validateInput(modelSchemas.FlowDocument, savedFlow)).toEqual({ ok: true, value: savedFlow });
  });

  it('limits the points of an edge: finite numbers, and not more than a line needs', () => {
    const edge = (points: unknown) =>
      validateInput(modelSchemas.Edge, { id: 'e', source: 'a', target: 'b', pathOptions: { points } });
    const point = { x: 1, y: -2.5 };
    expect(edge([]).ok).toBe(true);
    expect(edge(Array.from({ length: 1000 }, () => point)).ok).toBe(true);
    expect(edge(Array.from({ length: 1001 }, () => point)).ok).toBe(false);
    for (const x of [NaN, Infinity, '1', null]) expect(edge([{ x, y: 0 }]).ok, String(x)).toBe(false);
    expect(edge([{ ...point, z: 1 }]).ok).toBe(false);
  });

  it.each<[ModelSchemaName, JsonValue, string]>([
    ['Node', { id: 'a', position: { x: 0 }, data: {} }, '/position/y'],
    ['Node', { id: 'a', position: { x: 0, y: 0 }, data: {}, positon: 1 }, '/positon'],
    ['Node', { id: 'a', position: { x: 0, y: 0 }, data: {}, extent: [[0, 0], [1]] }, '/extent/1'],
    ['Edge', { id: 'e', source: 'a' }, '/target'],
    ['Edge', { id: 'e', source: 'a', target: 'b', markerEnd: { type: 'circle' } }, '/markerEnd/type'],
    ['Viewport', { x: 0, y: 0, zoom: 0 }, '/zoom'],
    ['Rect', { x: 0, y: 0, width: -1, height: 1 }, '/width'],
    ['FitViewOptions', { nodes: ['a'] }, '/nodes/0'],
  ])('%s refuses %j', (name, value, path) => {
    const answer = validateInput(modelSchemas[name], value);
    expect(answer.ok ? [] : answer.issues.map((issue) => issue.path)).toEqual([path]);
  });
});

describe('the helpers for tool authors', () => {
  it('pick properties and keep what was required', () => {
    const picked = pickProperties(modelSchemas.Node, ['id', 'type', 'position']);
    expect(Object.keys(picked.properties ?? {})).toEqual(['id', 'type', 'position']);
    expect(picked.required).toEqual(['id', 'position']);
    expect(picked.additionalProperties).toBe(false);
    expect(Object.isFrozen(picked)).toBe(true);
    expect(pickProperties({ type: 'object', properties: { a: {} } }, ['a']).required).toEqual([]);
  });

  it('make all properties optional, or some', () => {
    expect(makeOptional(modelSchemas.Node).required).toEqual([]);
    expect(makeOptional(modelSchemas.Node, ['data']).required).toEqual(['id', 'position']);
    expect(makeOptional({ type: 'object' }).required).toEqual([]);
  });

  it('refuse a property the schema does not have', () => {
    expect(() => pickProperties(modelSchemas.Node, ['toString'])).toThrow('no property "toString"');
    expect(() => makeOptional(modelSchemas.Node, ['lable'])).toThrow('no property "lable"');
    expect(() => pickProperties({}, ['a'])).toThrow(TypeError);
  });

  it('build the input of a command, and leave their arguments alone', () => {
    const items: JsonSchema = { type: 'string' };
    expect(arrayOf(items)).toEqual({ type: 'array', items });
    expect(Object.isFrozen(items)).toBe(false);

    const update = makeOptional(pickProperties(modelSchemas.Node, ['id', 'position', 'data']), ['position', 'data']);
    const input: JsonSchema = {
      type: 'object',
      properties: { nodes: arrayOf(update, { description: 'The changes.', minItems: 1, maxItems: 2 }) },
      required: ['nodes'],
    };
    expect(validateSchema(input)).toEqual([]);
    expect(validateInput(input, { nodes: [{ id: 'a' }] }).ok).toBe(true);
    expect(validateInput(input, { nodes: [] }).ok).toBe(false);
    expect(validateInput(input, { nodes: [{ position: { x: 0, y: 0 } }] }).ok).toBe(false);
  });

  it('build a result and a refusal', () => {
    expect(toolResult(['a'])).toEqual({ ok: true, result: ['a'] });
    expect(toolRefusal('unavailable', 'Nothing is selected.')).toStrictEqual({
      ok: false,
      error: { code: 'unavailable', message: 'Nothing is selected.' },
    });
    const issues = [{ path: '/id', message: 'is required' }];
    expect(toolRefusal('invalid-input', 'No.', issues).error.issues).toBe(issues);
  });
});

it('the directory exports what the glossary and its additions name', () => {
  expect(Object.keys(barrel).sort()).toEqual([
    'allowsMoreOf',
    'arrayOf',
    'defaultInputLimits',
    'describeFlow',
    'fullLookIssues',
    'graphInputIssues',
    'lookIssues',
    'lookSchemas',
    'lookSchemasOf',
    'makeOptional',
    'mergeLooks',
    'modelSchemas',
    'pickProperties',
    'placeNodes',
    'projectEdge',
    'projectNode',
    'toolRefusal',
    'toolResult',
    'typeIssues',
    'validateInput',
    'validateSchema',
  ]);
});
