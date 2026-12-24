import type { JsonValue } from '@wireloom/kernel';
import { Refused } from './json';
import { applyPatch, parsePointer, type PatchOperation } from './json-patch';

const patch = (document: JsonValue, ...operations: PatchOperation[]) => applyPatch(document, operations);

/** The paths of the issues of a patch that does not apply. */
function refusal(document: JsonValue, ...operations: PatchOperation[]): string {
  try {
    patch(document, ...operations);
  } catch (error) {
    if (error instanceof Refused) return error.issues.map(({ path, message }) => `${path} ${message}`).join('\n');
    throw error;
  }
  return 'applied';
}

describe('a JSON Pointer', () => {
  it.each([
    ['', []],
    ['/', ['']],
    ['/a/b', ['a', 'b']],
    ['/a~1b/m~0n', ['a/b', 'm~n']],
    ['/~01', ['~1']],
  ])('%j has the parts %j', (pointer, parts) => {
    expect(parsePointer(pointer)).toEqual(parts);
  });

  it.each(['a', '#/a', '/a~', '/a~2'])('%j is none', (pointer) => {
    expect(parsePointer(pointer)).toBeUndefined();
  });
});

describe('applyPatch()', () => {
  // The examples of RFC 6902, appendix A.
  it.each<[string, JsonValue, PatchOperation[], JsonValue]>([
    ['adds a member', { foo: 1 }, [{ op: 'add', path: '/baz', value: 2 }], { foo: 1, baz: 2 }],
    ['adds to a list', { a: [1, 3] }, [{ op: 'add', path: '/a/1', value: 2 }], { a: [1, 2, 3] }],
    ['adds to the end of a list', { a: [1] }, [{ op: 'add', path: '/a/-', value: [2] }], { a: [1, [2]] }],
    ['removes a member', { a: 1, b: 2 }, [{ op: 'remove', path: '/a' }], { b: 2 }],
    ['removes from a list', { a: [1, 2, 3] }, [{ op: 'remove', path: '/a/1' }], { a: [1, 3] }],
    ['replaces a value', { a: 1 }, [{ op: 'replace', path: '/a', value: null }], { a: null }],
    ['replaces in a list', { a: [1, 2] }, [{ op: 'replace', path: '/a/0', value: 3 }], { a: [3, 2] }],
    ['replaces the whole', { a: 1 }, [{ op: 'replace', path: '', value: [1] }], [1]],
    ['adds in place of the whole', { a: 1 }, [{ op: 'add', path: '', value: {} }], {}],
    ['moves a value', { a: { b: 1 }, c: {} }, [{ op: 'move', from: '/a/b', path: '/c/d' }], { a: {}, c: { d: 1 } }],
    ['moves in a list', { a: [1, 2, 3] }, [{ op: 'move', from: '/a/0', path: '/a/2' }], { a: [2, 3, 1] }],
    ['moves to the same place', { a: 1 }, [{ op: 'move', from: '/a', path: '/a' }], { a: 1 }],
    ['copies a value', { a: { b: [1] } }, [{ op: 'copy', from: '/a', path: '/c' }], { a: { b: [1] }, c: { b: [1] } }],
    ['copies the whole into itself', { a: 1 }, [{ op: 'copy', from: '', path: '/b' }], { a: 1, b: { a: 1 } }],
    [
      'tests a value',
      { a: { b: 1, c: [2] } },
      [{ op: 'test', path: '/a', value: { c: [2], b: 1 } }],
      { a: { b: 1, c: [2] } },
    ],
    [
      'reads escaped names',
      { 'a/b': 1, 'm~n': 2 },
      [
        { op: 'remove', path: '/a~1b' },
        { op: 'remove', path: '/m~0n' },
      ],
      {},
    ],
    [
      'takes numbers as names of an object',
      { a: { 1: 'x' } },
      [{ op: 'replace', path: '/a/1', value: 'y' }],
      { a: { 1: 'y' } },
    ],
  ])('%s', (_, document, operations, expected) => {
    const before = structuredClone(document);
    expect(patch(document, ...operations)).toEqual(expected);
    expect(document).toEqual(before);
  });

  it.each<[string, PatchOperation]>([
    ['/0/path There is nothing', { op: 'remove', path: '/b' }],
    ['/0/path There is nothing', { op: 'replace', path: '/b', value: 1 }],
    ['/0/path There is nothing', { op: 'add', path: '/b/c', value: 1 }],
    ['/0/path There is nothing', { op: 'add', path: '/text/c', value: 1 }],
    ['/0/path There is nothing', { op: 'add', path: '/nothing/c', value: 1 }],
    ['/0/path There is nothing', { op: 'remove', path: '/list/2' }],
    ['/0/path There is nothing', { op: 'remove', path: '/list/-' }],
    ['/0/path There is nothing', { op: 'remove', path: '/list/length' }],
    ['/0/path There is nothing', { op: 'replace', path: '/toString', value: 1 }],
    ['/0/path The list has no such place', { op: 'add', path: '/list/3', value: 1 }],
    ['/0/path The list has no such place', { op: 'add', path: '/list/01', value: 1 }],
    ['/0/path The list has no such place', { op: 'add', path: '/list/-1', value: 1 }],
    ['/0/path The list has no such place', { op: 'add', path: '/list/x', value: 1 }],
    ['/0/path The whole state', { op: 'remove', path: '' }],
    ['/0/from The whole state', { op: 'move', from: '', path: '/b' }],
    ['/0/path A value cannot be moved into itself', { op: 'move', from: '/a', path: '/a/b' }],
    ['/0/from There is nothing', { op: 'copy', from: '/b', path: '/c' }],
    ['/0/from is required', { op: 'move', path: '/c' }],
    ['/0/value is required', { op: 'add', path: '/c' }],
    ['/0/value The value at this path', { op: 'test', path: '/a', value: { x: 2 } }],
    ['/0/path This is not a JSON Pointer', { op: 'remove', path: 'a' }],
    ['/0/path This name is not allowed', { op: 'add', path: '/__proto__/polluted', value: 1 }],
    ['/0/path This name is not allowed', { op: 'add', path: '/a/constructor', value: 1 }],
    ['/0/from This name is not allowed', { op: 'copy', from: '/a/__proto__', path: '/b' }],
  ])('refuses: %s %j', (expected, operation) => {
    expect(refusal({ a: { x: 1 }, list: [1, 2], text: 'x', nothing: null }, operation)).toContain(expected);
    expect({}).not.toHaveProperty('polluted');
  });

  it('is all or nothing, and names the operation that does not apply', () => {
    const document = { a: 1 };
    expect(refusal(document, { op: 'add', path: '/b', value: 1 }, { op: 'remove', path: '/x' })).toContain('/1/path');
    expect(document).toEqual({ a: 1 });
  });

  it('gives back the same objects where nothing has changed', () => {
    const document = { nodes: { a: { x: 1 }, b: { x: 2 } }, edges: {} };
    const result = patch(document, { op: 'replace', path: '/nodes/a/x', value: 3 }) as typeof document;
    expect(result.nodes.b).toBe(document.nodes.b);
    expect(result.edges).toBe(document.edges);
  });

  it('does not write into a value it was given, nor into two places at once', () => {
    const value = { x: 1 };
    const result = patch(
      {},
      { op: 'add', path: '/a', value },
      { op: 'copy', from: '/a', path: '/b' },
      { op: 'replace', path: '/b/x', value: 2 },
      { op: 'replace', path: '/a/x', value: 3 },
    );
    expect(result).toEqual({ a: { x: 3 }, b: { x: 2 } });
    expect(value).toEqual({ x: 1 });
  });

  it('refuses copies of copies that would fill the memory', () => {
    const doubling = Array.from({ length: 60 }, (): PatchOperation => ({ op: 'copy', from: '', path: '/a/-' }));
    expect(refusal({ a: [1] }, ...doubling)).toContain('The patch copies too much');
  });
});
