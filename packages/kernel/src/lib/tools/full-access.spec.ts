import { describe, expect, it } from 'vitest';
import {
  allowsMoreOf,
  fullLookIssues,
  graphInputIssues,
  lookIssues,
  lookSchemas,
  lookSchemasOf,
  mergeLooks,
  validateSchema,
} from './index.js';

const pathsOf = (kind: 'node' | 'edge', element: object) => fullLookIssues(kind, element).map(({ path }) => path);

describe('full access', () => {
  it('has a valid schema for each field, and everything a careful application allows', () => {
    for (const kind of ['node', 'edge'] as const) {
      const full = lookSchemasOf('full')[kind];
      for (const schema of Object.values(full)) expect(validateSchema(schema)).toEqual([]);
      expect(Object.keys(full)).toEqual(expect.arrayContaining(Object.keys(lookSchemas[kind])));
    }
    expect(lookSchemasOf()).toBe(lookSchemas);
    expect(lookSchemasOf('safe')).toBe(lookSchemas);
  });

  it.each([
    ['node', { style: { background: 'url("https://example.com/logo.svg") center / contain', position: 'sticky' } }],
    [
      'node',
      { style: { '--mine': '1px', filter: 'blur(2px)', animation: 'pulse 1s infinite' }, class: 'card is-late' },
    ],
    ['node', { draggable: false, extent: 'parent', origin: [0.5, 0.5], dragHandle: '.grip > .icon, #top' }],
    ['node', { handles: [{ type: 'source', position: 'right', x: 10, y: 5 }], expandParent: true, ariaRole: 'img' }],
    ['node', { domAttributes: { 'data-step': 3, 'aria-describedby': 'help', title: 'A step', tabIndex: -1 } }],
    ['node', { class: null, dragHandle: null, extent: null, domAttributes: null, draggable: null, style: null }],
    ['edge', { markerEnd: 'my-marker', reconnectable: 'source', interactionWidth: 40, class: 'hot' }],
    ['edge', { markerEnd: { type: 'arrow', color: 'url(#paint)', orient: 'auto' }, markerStart: null }],
  ] as const)('takes a %s with %j', (kind, element) => {
    expect(fullLookIssues(kind, element)).toEqual([]);
  });

  it('is what the careful rules refuse', () => {
    const element = { style: { background: 'url(https://example.com/a.png)' } };
    expect(lookIssues('node', element)).toHaveLength(1);
    const context = { isNew: true, types: () => undefined, find: () => undefined };
    expect(graphInputIssues({ nodes: [element] }, context)).toHaveLength(1);
    expect(graphInputIssues({ nodes: [element] }, { ...context, access: 'safe' })).toHaveLength(1);
    expect(graphInputIssues({ nodes: [element] }, { ...context, access: 'full' })).toEqual([]);
  });

  it.each([
    'onclick',
    'onLoad',
    'ONFOCUS',
    'style',
    'class',
    'id',
    'innerHTML',
    'srcdoc',
    'contentEditable',
    'a b',
    '',
  ])('never sets the attribute "%s"', (name) => {
    expect(pathsOf('node', { domAttributes: { [name]: 'alert(1)' } })).toEqual([`/domAttributes/${name}`]);
    expect(pathsOf('edge', { domAttributes: { [name]: 'alert(1)' } })).toEqual([`/domAttributes/${name}`]);
  });

  it.each([
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'java\nscript:alert(1)',
    '\u0001javascript :x',
    'vbscript:x',
  ])('never sets an attribute to %j', (value) => {
    expect(pathsOf('node', { domAttributes: { href: value } })).toEqual(['/domAttributes/href']);
  });

  it.each(['..', 'a[', ':has(', '{}', '.a,,', '.a ,, .b', 'a > > b', '.a,>b', '1a', ''])(
    'refuses the selector %j, which would end a drag',
    (dragHandle) => {
      expect(pathsOf('node', { dragHandle })).toEqual(['/dragHandle']);
    },
  );

  it('still wants the right kind of value', () => {
    expect(pathsOf('node', { draggable: 'no', style: 'color: red', class: 7 }).sort()).toEqual([
      '/class',
      '/draggable',
      '/style',
    ]);
    expect(pathsOf('node', { style: { 'color;x': 'red' } })).toEqual(['/style/color;x']);
    expect(pathsOf('node', { style: { background: 'x'.repeat(10_001) } })).toEqual(['/style/background']);
    // What an object has from its prototype was not sent.
    expect(fullLookIssues('node', Object.create({ draggable: 'no' }) as object)).toEqual([]);
  });

  it('is put on what is there, and null takes a field away', () => {
    const current = {
      id: 'a',
      position: { x: 0, y: 0 },
      data: {},
      class: 'old',
      domAttributes: { title: 'A', lang: 'en' },
    };
    const wanted = { class: null, draggable: false, domAttributes: { title: null, 'data-x': 1 } };
    expect(mergeLooks('node', wanted, current, () => ({}))).toEqual({
      class: undefined,
      draggable: false,
      domAttributes: { lang: 'en', 'data-x': 1 },
    });
  });

  it('says when a change lets a person do more', () => {
    expect(allowsMoreOf()).toBe(false);
    expect(allowsMoreOf([{ id: 'a', class: 'x', draggable: false }])).toBe(false);
    for (const change of [{ draggable: true }, { deletable: null }, { reconnectable: 'source' }, { extent: null }]) {
      expect(allowsMoreOf([{ id: 'a' }, change])).toBe(true);
    }
  });
});
