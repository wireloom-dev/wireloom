import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { FlowToolIssue, JsonSchema, JsonValue } from '../model/index.js';
import { checkProperty } from '../testing/property.js';
import { defaultInputLimits, modelSchemas, validateInput, validateSchema, type InputLimits } from './index.js';

const issuesOf = (schema: JsonSchema, value: unknown, limits?: InputLimits): readonly FlowToolIssue[] => {
  const answer = validateInput(schema, value, limits);
  return answer.ok ? [] : answer.issues;
};
const pathsOf = (schema: JsonSchema, value: unknown, limits?: InputLimits): string[] =>
  issuesOf(schema, value, limits).map(({ path }) => path);
const accepts = (schema: JsonSchema, value: unknown): boolean => validateInput(schema, value).ok;
const free: JsonSchema = { type: 'object', additionalProperties: true };

describe('validateInput', () => {
  it.each<[string, JsonSchema, JsonValue[], JsonValue[]]>([
    ['string', { type: 'string' }, ['', 'a'], [1, null, [], {}, true]],
    ['number', { type: 'number' }, [0, 1.5, -1], ['1', null]],
    ['integer', { type: 'integer' }, [0, -3], [1.5, '1']],
    ['boolean', { type: 'boolean' }, [true, false], [0, 'true']],
    ['null', { type: 'null' }, [null], [0, '', {}]],
    ['array', { type: 'array' }, [[], [1, 'a']], [{}, 'a']],
    ['object', { type: 'object' }, [{}], [[], null, { a: 1 }]],
    ['a list of types', { type: ['string', 'null'] }, ['a', null], [1]],
    ['no type', {}, [1, 'a', null, [{}], { a: { b: 1 } }], []],
    ['minimum and maximum', { minimum: 1, maximum: 2 }, [1, 2, 'a'], [0.9, 2.1]],
    ['exclusive limits', { exclusiveMinimum: 1, exclusiveMaximum: 2 }, [1.5], [1, 2]],
    // Four emoji are eight UTF-16 units.
    ['lengths', { minLength: 2, maxLength: 4 }, ['ab', '😀😀😀😀'], ['a', '😀', 'abcde']],
    ['item counts', { minItems: 1, maxItems: 2 }, [[1], [1, 2]], [[], [1, 2, 3]]],
    ['items', { items: { type: 'number' } }, [[], [1]], [['a']]],
    ['const', { const: { a: [1, null] } }, [{ a: [1, null] }], [{ a: [1] }, { a: [1, 0] }, { a: 1 }, {}, 1, [1]]],
    ['const by name', { const: { a: 1 } }, [{ a: 1 }], [{ toString: 1 }, { b: 1 }]],
    ['const list', { const: [1] }, [[1]], [{ 0: 1 }, 1]],
    ['enum', { enum: ['a', 1, null] }, ['a', 1, null], ['b', '1', false]],
    ['anyOf', { anyOf: [{ type: 'string' }, { minimum: 5 }] }, ['a', 5], [4]],
    ['oneOf', { oneOf: [{ type: 'number' }, { minimum: 5 }] }, [4, 'a'], [5]],
    ['a schema for other properties', { additionalProperties: { type: 'number' } }, [{}, { a: 1 }], [{ a: 'b' }]],
    ['no other properties', { additionalProperties: false }, [{}], [{ a: 1 }]],
    ['required alone', { required: ['a'] }, [{ a: 1, b: 2 }, 'text'], [{ b: 2 }]],
  ])('checks %s', (_, schema, valid, invalid) => {
    expect(validateSchema(schema)).toEqual([]);
    for (const value of valid) expect(validateInput(schema, value)).toEqual({ ok: true, value });
    for (const value of invalid) expect(accepts(schema, value), JSON.stringify(value)).toBe(false);
  });

  it('reports every issue with a JSON Pointer and a message', () => {
    const schema: JsonSchema = {
      type: 'object',
      properties: { ids: { type: 'array', items: { type: 'string' } }, 'a/b~c': { type: 'number' } },
      required: ['ids', 'name'],
    };
    expect(issuesOf(schema, { ids: ['a', 1, null], 'a/b~c': 'x', other: 1 })).toEqual([
      { path: '/ids/1', message: 'must be string, not integer' },
      { path: '/ids/2', message: 'must be string, not null' },
      { path: '/a~1b~0c', message: 'must be number, not string' },
      { path: '/other', message: 'is not a known property' },
      { path: '/name', message: 'is required' },
    ]);
  });

  it('applies defaults, also inside a default and for a missing input', () => {
    const schema: JsonSchema = {
      type: 'object',
      properties: {
        limit: { type: 'integer', default: 20 },
        page: { type: 'object', properties: { size: { type: 'number', default: 5 } }, default: {} },
        extra: { ...free, default: { list: [1] } },
        none: { type: 'null', default: null },
      },
      required: ['limit'],
      default: {},
    };
    const value = { limit: 20, page: { size: 5 }, extra: { list: [1] }, none: null };
    expect(validateInput(schema, {})).toEqual({ ok: true, value });
    expect(validateInput(schema, undefined)).toEqual({ ok: true, value });
    expect(validateInput(schema, { limit: undefined })).toEqual({ ok: true, value });
    expect(validateInput(schema, { limit: 3 })).toEqual({ ok: true, value: { ...value, limit: 3 } });
    expect(pathsOf({ type: 'object' }, undefined)).toEqual(['']);
  });

  it('returns a copy and shares nothing with the input or the schema', () => {
    const input = { data: { list: [1] } };
    const schema: JsonSchema = { type: 'object', properties: { data: free, more: { ...free, default: { a: {} } } } };
    const first = validateInput(schema, input);
    const second = validateInput(schema, input);
    if (!first.ok || !second.ok) throw new Error('refused');
    const [a, b] = [first.value, second.value] as { data: { list: number[] }; more: { a: object } }[];
    expect(a?.data).toEqual(input.data);
    expect(a?.data).not.toBe(input.data);
    expect(a?.data.list).not.toBe(input.data.list);
    expect(a?.more.a).not.toBe(b?.more.a);
    expect(a?.more.a).not.toBe((schema.properties?.['more']?.default as { a: object }).a);
  });

  describe('with alternatives', () => {
    const shape: JsonSchema = {
      type: 'object',
      properties: { id: { type: 'string' }, size: { type: 'number', default: 1 } },
      required: ['id'],
      oneOf: [
        { properties: { kind: { const: 'circle' }, radius: { type: 'number' } }, required: ['kind', 'radius'] },
        { properties: { kind: { const: 'text' }, text: { type: 'string' } }, required: ['kind'] },
      ],
    };

    it('accepts the names of the alternative and of the schema around it', () => {
      expect(validateInput(shape, { id: 'a', kind: 'circle', radius: 1 })).toEqual({
        ok: true,
        value: { id: 'a', kind: 'circle', radius: 1, size: 1 },
      });
      expect(accepts(shape, { id: 'a', kind: 'text', text: 'x' })).toBe(true);
    });

    it('never lets a property through that belongs to another alternative, or to none', () => {
      expect(accepts(shape, { id: 'a', kind: 'circle', radius: 1, text: 5 })).toBe(false);
      expect(accepts(shape, { id: 'a', kind: 'text', extra: 1 })).toBe(false);
    });

    it('lets other properties through where the schema around it says so', () => {
      const anyOf = [{ required: ['a'] }, { required: ['b'], anyOf: [{ required: ['c'] }] }];
      expect(accepts({ ...free, anyOf }, { a: 1, z: 1 })).toBe(true);
      expect(accepts({ ...free, anyOf }, { b: 1, c: 1, z: 1 })).toBe(true);
      expect(accepts({ ...free, anyOf }, { b: 1, z: 1 })).toBe(false);
      expect(accepts({ type: 'object', properties: { a: {} }, anyOf }, { a: 1, z: 1 })).toBe(false);
      expect(accepts({ type: 'object', properties: { a: {} }, anyOf, additionalProperties: false }, { a: 1 })).toBe(
        true,
      );
    });

    it('reports what is wrong inside the only alternative for this kind of value', () => {
      const schema: JsonSchema = {
        anyOf: [{ type: 'string' }, { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } } }],
      };
      expect(pathsOf(schema, { a: 'x', b: 'y' })).toEqual(['/a', '/b']);
      expect(pathsOf(schema, { a: 'x', b: 'y' }, { maxIssues: 1 })).toEqual(['/a']);
      expect(issuesOf(schema, 1)).toEqual([{ path: '', message: 'matches none of the allowed forms' }]);
      expect(issuesOf({ oneOf: [{ minimum: 1 }, { type: 'number' }] }, 1)[0]?.message).toContain('more than one');
    });
  });

  it('accepts nothing for a schema that is not supported', () => {
    const [issue] = issuesOf({ type: 'string', pattern: '^a' } as JsonSchema, 'a');
    expect(issue?.path).toBe('');
    expect(issue?.message).toContain('The keyword "pattern" is not supported.');
    expect(accepts(null as unknown as JsonSchema, 'a')).toBe(false);
  });
});

describe('hostile input', () => {
  it.each<[string, unknown]>([
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['a function', () => 1],
    ['a symbol', Symbol('a')],
    ['a bigint', 1n],
    ['a date', new Date(0)],
    ['a map', new Map([['a', 1]])],
    [
      'an instance of a class',
      new (class Secret {
        value = 1;
      })(),
    ],
    ['an object that inherits', Object.create({ inherited: 1 })],
  ])('refuses %s, at the top, in an object and in an array', (_, value) => {
    expect(pathsOf({}, value)).toEqual(['']);
    expect(pathsOf(free, { a: value })).toEqual(['/a']);
    expect(pathsOf({}, [1, value])).toEqual(['/1']);
  });

  it('refuses undefined in an array and an array with holes', () => {
    expect(pathsOf({}, [undefined])).toEqual(['/0']);
    expect(pathsOf({}, new Array(2))).toEqual(['/0', '/1']);
  });

  it('accepts plain objects without a prototype or from another realm', () => {
    const bare = Object.assign(Object.create(null) as object, { a: 1 });
    const foreign = Object.assign(Object.create(Object.create(null) as object) as object, { a: 1 });
    expect(validateInput(free, bare)).toEqual({ ok: true, value: { a: 1 } });
    expect(validateInput(free, foreign)).toEqual({ ok: true, value: { a: 1 } });
  });

  it('does not see inherited, hidden and symbol properties', () => {
    const input = Object.defineProperty({ a: 1, [Symbol('s')]: 2 }, 'hidden', { value: 3, enumerable: false });
    expect(validateInput(free, input)).toEqual({ ok: true, value: { a: 1 } });
    const schema: JsonSchema = { type: 'object', properties: { a: {} } };
    let answer;
    Object.defineProperty(Object.prototype, 'polluted', { value: 1, enumerable: true, configurable: true });
    try {
      answer = validateInput(schema, { a: 1 });
    } finally {
      Reflect.deleteProperty(Object.prototype, 'polluted');
    }
    expect(answer).toEqual({ ok: true, value: { a: 1 } });
  });

  it.each(['__proto__', 'constructor'])('refuses the name %s everywhere, also in free-form data', (name) => {
    const input = JSON.parse(`{"data":{"list":[{"${name}":{"prototype":{"admin":true}}}]}}`) as unknown;
    expect(pathsOf(free, input)).toEqual([`/data/list/0/${name}`]);
    expect(pathsOf({ type: 'object', properties: { [name]: {} } }, {})).toEqual(['']);
    expect(({} as Record<string, unknown>)['admin']).toBeUndefined();
  });

  it('treats the names of Object.prototype as any other name', () => {
    const closed: JsonSchema = { type: 'object', properties: {} };
    expect(pathsOf(closed, { toString: 1, hasOwnProperty: 1, valueOf: 1 })).toEqual([
      '/toString',
      '/hasOwnProperty',
      '/valueOf',
    ]);
    expect(pathsOf({ type: 'object', properties: { toString: {} }, required: ['toString'] }, {})).toEqual([
      '/toString',
    ]);
    const answer = validateInput(free, { toString: 1 });
    expect(answer.ok && Object.hasOwn(answer.value as object, 'toString')).toBe(true);
  });

  /** An array of `length` items that counts how often it is read. */
  const counted = (length: number, item: unknown) => {
    const reads = { count: 0 };
    const array = new Proxy([] as unknown[], {
      get(target, key) {
        reads.count++;
        if (key === 'length') return length;
        return typeof key === 'string' && /^\d+$/.test(key) ? item : (Reflect.get(target, key) as unknown);
      },
    });
    return { array, reads };
  };

  it('refuses a huge array before it reads an item', () => {
    const { array, reads } = counted(1e9, 1);
    expect(issuesOf({}, array)).toEqual([
      { path: '', message: 'has too many items: at most 10000 values in the whole input' },
    ]);
    expect(reads.count).toBeLessThan(5);
    expect(pathsOf(free, { a: new Array(4e9) })).toEqual(['/a']);
    for (const length of [NaN, -1e9]) expect(accepts({}, counted(length, 1).array)).toBe(false);
  });

  it('counts the items of the whole input, so shared parts cannot multiply', () => {
    let bomb: unknown = 'x';
    for (let level = 0; level < 30; level++) bomb = Array.from({ length: 10 }, () => bomb);
    expect(issuesOf({}, bomb)).toHaveLength(1);

    const { array, reads } = counted(100, null);
    expect(accepts({}, new Array(500).fill(array))).toBe(false);
    expect(reads.count).toBeLessThan(2 * defaultInputLimits.maxItems);
  });

  it('stops at the limit in an object with many properties', () => {
    let reads = 0;
    const input: Record<string, unknown> = {};
    for (let index = 0; index < 100; index++) {
      Object.defineProperty(input, `p${String(index)}`, { enumerable: true, get: () => reads++ });
    }
    expect(pathsOf(free, input, { maxItems: 10 })).toEqual(['']);
    expect(reads).toBe(10);
    expect(accepts(free, Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`p${String(i)}`, i])))).toBe(
      true,
    );
  });

  it('refuses deep nesting and an object that refers to itself', () => {
    const nest = (levels: number): unknown => {
      let value: unknown = 1;
      for (let level = 0; level < levels; level++) value = level % 2 ? [value] : { a: value };
      return value;
    };
    expect(accepts({}, nest(32))).toBe(true);
    const [issue] = issuesOf({}, nest(100_000));
    expect(issue?.message).toBe('is nested too deeply: at most 32 levels');
    expect(issue?.path.split('/')).toHaveLength(33);
    // Without a limit the stack is the limit, and that is an issue too.
    expect(issuesOf({}, nest(100_000), { maxDepth: Infinity })).toEqual([{ path: '', message: 'could not be read' }]);

    const self: Record<string, unknown> = { name: 'a' };
    self['list'] = [self];
    expect(issuesOf(free, self)).toEqual([{ path: '/list/0', message: 'refers to itself' }]);
    const shared = { a: 1 };
    expect(accepts(free, { first: shared, second: shared })).toBe(true);
  });

  it('refuses a very long string and a very long property name, and repeats neither', () => {
    expect(accepts({}, 'x'.repeat(100_000))).toBe(true);
    const long = 'x'.repeat(1e7);
    expect(issuesOf(free, { a: long })).toEqual([{ path: '/a', message: 'is too long: at most 100000 characters' }]);
    expect(issuesOf(free, { [long]: 1 })).toEqual([
      { path: '', message: 'has a property name that is too long: at most 256 characters' },
    ]);
    expect(JSON.stringify(issuesOf({ enum: ['a'] }, 'secret text'))).not.toContain('secret');
  });

  it('ends after the largest number of issues', () => {
    const numbers = Array.from({ length: 5000 }, (_, index) => index);
    const strings: JsonSchema = { items: { type: 'string' } };
    expect(issuesOf(strings, numbers)).toHaveLength(20);
    expect(issuesOf(strings, numbers, { maxIssues: 3 })).toHaveLength(3);
    expect(issuesOf(strings, numbers, { maxIssues: 0 })).toHaveLength(1);
    expect(
      issuesOf(
        {},
        numbers.map(() => NaN),
        { maxIssues: 0 },
      ),
    ).toHaveLength(1);
    const names = Object.fromEntries(numbers.map((index) => [`p${String(index)}`, index]));
    expect(issuesOf({ type: 'object' }, names)).toHaveLength(20);
    expect(issuesOf({ type: 'object', required: ['a'] }, names)).toHaveLength(20);
  });

  it('never throws, whatever the input does', () => {
    const thrower = (): never => {
      throw new Error('internal secret');
    };
    const inputs: unknown[] = [
      Object.defineProperty({}, 'a', { enumerable: true, get: thrower }),
      new Proxy({}, { ownKeys: thrower }),
      new Proxy({}, { getPrototypeOf: thrower }),
      Proxy.revocable({}, {}).proxy,
    ];
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    inputs.push(revoked.proxy);
    for (const input of inputs) {
      expect(() => validateInput(free, input)).not.toThrow();
      expect(JSON.stringify(validateInput(free, input))).not.toContain('secret');
    }
    expect(issuesOf(free, inputs[0])).toEqual([{ path: '', message: 'could not be read' }]);
  });

  it('never throws and never accepts what is not JSON, for any value', () =>
    checkProperty(
      fc.property(
        fc.anything({
          withBigInt: true,
          withDate: true,
          withMap: true,
          withSet: true,
          withNullPrototype: true,
          withSparseArray: true,
          withTypedArray: true,
          key: fc.oneof(fc.string(), fc.constantFrom('__proto__', 'constructor', 'toString', 'x', 'id')),
        }),
        fc.constantFrom<JsonSchema>({}, free, ...Object.values(modelSchemas)),
        (value, schema) => {
          const answer = validateInput(schema, value);
          if (!answer.ok) return answer.issues.length > 0;
          expect(validateInput(schema, answer.value)).toEqual(answer);
          expect(JSON.parse(JSON.stringify(answer.value))).toEqual(JSON.parse(JSON.stringify(value)));
          return true;
        },
      ),
      { numRuns: 2000 },
    ));
});

describe('validateSchema', () => {
  it.each(['pattern', 'format', '$ref', 'allOf', 'not', 'patternProperties', 'uniqueItems', 'multipleOf', 'toString'])(
    'refuses the keyword %s, wherever it is, and names it',
    (keyword) => {
      const inner = { [keyword]: 1 };
      const places: [unknown, string][] = [
        [inner, ''],
        [{ properties: { a: inner } }, '/properties/a'],
        [{ items: inner }, '/items'],
        [{ additionalProperties: inner }, '/additionalProperties'],
        [{ oneOf: [{}, inner] }, '/oneOf/1'],
        [{ anyOf: [inner] }, '/anyOf/0'],
      ];
      for (const [schema, path] of places) {
        expect(validateSchema(schema)).toEqual([
          { path: `${path}/${keyword.replaceAll('/', '~1')}`, message: `The keyword "${keyword}" is not supported.` },
        ]);
      }
    },
  );

  it.each<[string, unknown, string]>([
    ['not an object', 'string', ''],
    ['a boolean', true, ''],
    ['an array', [], ''],
    ['nothing', undefined, ''],
    ['an unknown type', { type: 'date' }, '/type'],
    ['no type at all', { type: [] }, '/type'],
    ['an unknown type in a list', { type: ['string', 'any'] }, '/type'],
    ['a title that is no text', { title: 1 }, '/title'],
    ['an empty enum', { enum: [] }, '/enum'],
    ['no alternatives', { oneOf: [] }, '/oneOf'],
    ['properties that are a list', { properties: [] }, '/properties'],
    ['a property that is no schema', { properties: { a: 'string' } }, '/properties/a'],
    ['required that is no list', { required: 'a' }, '/required'],
    ['required that has no names', { required: [1] }, '/required'],
    ['a list of item schemas', { items: [{}] }, '/items'],
    ['a length that is no number', { maxLength: '5' }, '/maxLength'],
    ['a length that is not whole', { minLength: 1.5 }, '/minLength'],
    ['a negative count', { minItems: -1 }, '/minItems'],
    ['a limit that is no number', { minimum: '1' }, '/minimum'],
    ['a limit that JSON cannot hold', { maximum: Infinity }, '/maximum'],
    ['oneOf beside anyOf', { oneOf: [{}], anyOf: [{}] }, ''],
    [
      'a default inside an alternative',
      { anyOf: [{ properties: { a: { default: 1 } } }] },
      '/anyOf/0/properties/a/default',
    ],
    ['a default of the wrong type', { type: 'string', default: 1 }, '/default'],
    ['a function', { default: () => 1 }, '/default'],
    ['a property named __proto__', { properties: JSON.parse('{"__proto__":{}}') as object }, '/properties/__proto__'],
  ])('refuses %s', (_, schema, path) => {
    expect(validateSchema(schema).map((issue) => issue.path)).toEqual([path]);
  });

  it('never throws', () => {
    const self: Record<string, unknown> = {};
    self['items'] = self;
    expect(validateSchema(self)[0]?.path).toBe('/items');
    const broken = Object.defineProperty({}, 'type', {
      enumerable: true,
      get: () => {
        throw new Error();
      },
    });
    expect(validateSchema(broken)).toEqual([{ path: '', message: 'The schema could not be read.' }]);
  });
});

/* Generated schemas, each with values it accepts and a way to break them at a known place. */

type Break = Readonly<{ path: string; value: JsonValue }>;
type Case = Readonly<{ schema: JsonSchema; value: JsonValue; breaks: readonly Break[] }>;

/** An independent reading of the subset, without copies, defaults or issues. */
function satisfies(schema: JsonSchema, value: JsonValue): boolean {
  const { type, properties = {}, required = [], additionalProperties, items } = schema;
  const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const types = type === undefined ? undefined : [type].flat();
  if (types && !types.some((t) => t === kind || (t === 'integer' && Number.isInteger(value)))) return false;
  if (schema.enum && !schema.enum.some((option) => JSON.stringify(option) === JSON.stringify(value))) return false;
  if (typeof value === 'string') {
    const { length } = Array.from(value);
    if (length < (schema.minLength ?? 0) || length > (schema.maxLength ?? Infinity)) return false;
  }
  if (typeof value === 'number' && (value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity))) {
    return false;
  }
  if (Array.isArray(value)) {
    const list = value as readonly JsonValue[];
    if (list.length < (schema.minItems ?? 0) || list.length > (schema.maxItems ?? Infinity)) return false;
    if (items && !list.every((item) => satisfies(items, item))) return false;
  } else if (typeof value === 'object' && value !== null) {
    const object = value as Record<string, JsonValue>;
    if (!required.every((name) => Object.hasOwn(object, name))) return false;
    for (const [name, item] of Object.entries(object)) {
      const child = Object.hasOwn(properties, name) ? properties[name] : undefined;
      if (child ? !satisfies(child, item) : additionalProperties !== true) return false;
    }
  }
  if (schema.anyOf && !schema.anyOf.some((branch) => satisfies(branch, value))) return false;
  return true;
}

const at = (segment: string | number, { path, value }: Break, put: (value: JsonValue) => JsonValue): Break => ({
  path: `/${String(segment)}${path}`,
  value: put(value),
});

const scalarCase: fc.Arbitrary<Case> = fc.oneof(
  fc.record({ value: fc.string({ minLength: 1, maxLength: 5 }) }).map(({ value }) => ({
    schema: { type: 'string', minLength: 1, maxLength: 10 } as const,
    value,
    breaks: [1, null, '', 'x'.repeat(11), [], {}].map((wrong) => ({ path: '', value: wrong })),
  })),
  fc.integer({ min: -5, max: 5 }).map((value) => ({
    schema: { type: 'integer', minimum: -5, maximum: 5 } as const,
    value,
    breaks: ['1', 1.5, -6, 6, true].map((wrong) => ({ path: '', value: wrong })),
  })),
  fc.constantFrom('a', 'b').map((value) => ({
    schema: { enum: ['a', 'b'] },
    value,
    breaks: ['c', 0, null].map((wrong) => ({ path: '', value: wrong })),
  })),
  fc.oneof(fc.boolean(), fc.constant(null)).map((value) => ({
    schema: { anyOf: [{ type: 'boolean' as const }, { type: 'null' as const }] },
    value,
    breaks: ['x', 0, []].map((wrong) => ({ path: '', value: wrong })),
  })),
);

const { tree: caseArbitrary } = fc.letrec<{ tree: Case; list: Case; object: Case }>((tie) => ({
  tree: fc.oneof({ depthSize: 'small', withCrossShrink: true }, scalarCase, tie('list'), tie('object')),
  list: tie('tree').chain((item) =>
    fc.integer({ min: 1, max: 3 }).map((count) => {
      const value = Array.from({ length: count }, () => item.value);
      return {
        schema: { type: 'array', items: item.schema, minItems: 1, maxItems: 3 } as const,
        value,
        breaks: [
          { path: '', value: [] },
          { path: '', value: Array.from({ length: 4 }, () => item.value) },
          { path: '', value: 'x' },
          ...item.breaks.map((broken) => at(count - 1, broken, (wrong) => [...value.slice(1), wrong])),
        ],
      };
    }),
  ),
  object: fc
    .dictionary(
      fc.constantFrom('a', 'b', 'c', 'toString'),
      fc.record({ item: tie('tree'), use: fc.constantFrom('required', 'optional', 'missing', 'default') }),
      { maxKeys: 4, noNullPrototype: true },
    )
    .map((fields) => {
      const all = Object.entries(fields);
      const present = all.filter(([, { use }]) => use === 'required' || use === 'optional');
      const value = Object.fromEntries(present.map(([name, { item }]) => [name, item.value]));
      const required = all.filter(([, { use }]) => use === 'required').map(([name]) => name);
      return {
        schema: {
          type: 'object',
          properties: Object.fromEntries(
            all.map(([name, { item, use }]) => [
              name,
              use === 'default' ? { ...item.schema, default: item.value } : item.schema,
            ]),
          ),
          required,
        } as const,
        value,
        breaks: [
          { path: '', value: null },
          { path: '/unknown', value: { ...value, unknown: 1 } },
          ...required.map((name) => ({
            path: `/${name}`,
            value: Object.fromEntries(Object.entries(value).filter(([key]) => key !== name)),
          })),
          ...present.flatMap(([name, { item }]) =>
            item.breaks.map((broken) => at(name, broken, (wrong) => ({ ...value, [name]: wrong }))),
          ),
        ],
      };
    }),
}));

describe('for generated schemas', () => {
  it('an accepted value satisfies its schema, keeps what was sent and is accepted again unchanged', () =>
    checkProperty(
      fc.property(caseArbitrary, ({ schema, value }) => {
        expect(validateSchema(schema)).toEqual([]);
        const answer = validateInput(schema, value);
        if (!answer.ok) throw new Error(JSON.stringify(answer.issues));
        const completed = answer.value as JsonValue;
        expect(satisfies(schema, completed)).toBe(true);
        if (typeof value === 'object' && value !== null) expect(completed).toMatchObject(value);
        expect(validateInput(schema, completed)).toEqual(answer);
      }),
      { numRuns: 1000 },
    ));

  it('a broken value is refused with an issue at the place that is broken', () =>
    checkProperty(
      fc.property(caseArbitrary, fc.nat(), ({ schema, breaks }, pick) => {
        const broken = breaks[pick % breaks.length];
        if (!broken) throw new Error('nothing to break');
        expect(satisfies(schema, broken.value)).toBe(false);
        expect(pathsOf(schema, broken.value)).toContain(broken.path);
      }),
      { numRuns: 2000 },
    ));
});
