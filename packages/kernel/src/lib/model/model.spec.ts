import { describe, expect, it } from 'vitest';

import {
  defaultAriaLabelConfig,
  defaults,
  errorMessages,
  flowToolNamePattern,
  getMoveMessage,
  oppositePosition,
} from './index.js';
import { notImplemented } from './stub.js';

describe('kernel model', () => {
  it('has a message for the upstream codes 001 to 016 and for the five new conditions', () => {
    const upstream = Array.from({ length: 16 }, (_, i) => `error${String(i + 1).padStart(3, '0')}`);
    expect(Object.keys(errorMessages).sort()).toEqual([
      ...upstream,
      'error101',
      'error102',
      'error103',
      'error104',
      'error105',
    ]);
    expect([
      errorMessages.error001(),
      errorMessages.error002(),
      errorMessages.error003('x'),
      errorMessages.error004(),
      errorMessages.error005(),
      errorMessages.error006(),
      errorMessages.error007('x'),
      errorMessages.error008('source', { id: 'e', sourceHandle: 's', targetHandle: null }),
      errorMessages.error008('target', { id: 'e', sourceHandle: null, targetHandle: 't' }),
      errorMessages.error009('x'),
      errorMessages.error010(),
      errorMessages.error011('x'),
      errorMessages.error012('x'),
      errorMessages.error013(),
      errorMessages.error014(),
      errorMessages.error015(),
      errorMessages.error016('x'),
    ]).not.toContain('');
    expect(errorMessages.error101('node', 'a')).toBe('Duplicate node id "a".');
    expect(errorMessages.error102('edge', 'e')).toBe('The edge "e" is defined by two sources.');
    expect(errorMessages.error103(['a', 'b', 'a'])).toBe('Cycle in the parent chain: a -> b -> a.');
    expect(errorMessages.error104('a', 'p')).toBe('The parent "p" of node "a" does not exist.');
    expect(errorMessages.error105('a', 'p')).toBe('Node "a" is listed before its parent "p".');
  });

  it('holds the defaults that have a shape', () => {
    expect(defaults.fitViewPadding).toBe('5%');
    expect(defaults.translateExtent[0][0]).toBe(-Infinity);
    expect(oppositePosition[defaults.handlePosition]).toBe('bottom');
    expect(defaultAriaLabelConfig['node.a11yDescription.ariaLiveMessage']({ direction: 'up', x: 1, y: 2 })).toBe(
      'Moved selected node up. New position, x: 1, y: 2',
    );
  });

  it('has a text of its own for every message', () => {
    const texts = Object.values(defaultAriaLabelConfig).map((message) =>
      typeof message === 'string'
        ? message
        : (message as (values: object) => string)({
            id: 'i',
            source: 's',
            target: 't',
            nodes: 1,
            edges: 2,
            zoom: 1.256,
          }),
    );
    expect(texts).toEqual(
      expect.arrayContaining([
        'Flow',
        'Node i',
        'Edge from s to t',
        'Selected nodes: 1, edges: 2',
        'Connected s to t',
        'Deleted nodes: 1, edges: 2',
        'Zoom 126%',
      ]),
    );
    expect(texts).not.toContain('');
  });

  it('says where a move by a key went, in whole numbers', () => {
    const at = { x: -0.4, y: 12.9 };
    const directions = [
      [5, 0],
      [-5, 0],
      [0, 5],
      [0, -5],
    ].map(([x = 0, y = 0]) => getMoveMessage({ x, y }, at).direction);
    expect(directions).toEqual(['right', 'left', 'down', 'up']);
    expect(getMoveMessage({ x: 5, y: 0 }, at)).toStrictEqual({ direction: 'right', x: 0, y: 12 });
  });

  it('allows only tool names that every agent protocol accepts', () => {
    expect(['graph_addNodes', 'left-viewport_set'].every((name) => flowToolNamePattern.test(name))).toBe(true);
    expect(['graph.addNodes', '', 'a'.repeat(65)].some((name) => flowToolNamePattern.test(name))).toBe(false);
  });

  it('fails a stub with the work package that will write it', () => {
    expect(() => notImplemented('WP-000')).toThrow('WP-000');
  });
});
