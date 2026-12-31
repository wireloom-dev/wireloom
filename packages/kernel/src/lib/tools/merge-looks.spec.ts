import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '../model/index.js';
import { mergeLooks } from './index.js';

const parse = (text: string) => Object.fromEntries([text.split(': ')]) as object;
const node = (style: Node['style']): Node => ({ id: 'a', position: { x: 0, y: 0 }, data: {}, ...(style && { style }) });

describe('mergeLooks', () => {
  it('changes a style property by property, by either name', () => {
    const before = node({ 'border-color': 'red', color: 'blue', '--xy-A': 1 });
    const style = { borderColor: 'green', color: null, '--xy-a': 2 };
    expect(mergeLooks('node', { id: 'a', style }, before, parse)).toEqual({
      id: 'a',
      style: { '--xy-A': 1, borderColor: 'green', '--xy-a': 2 },
    });
    expect(mergeLooks('node', { style: { fill: 'red' } }, node('color: blue'), parse)).toEqual({
      style: { color: 'blue', fill: 'red' },
    });
  });

  it('has nothing left of a style without properties, and of what is null', () => {
    expect(mergeLooks('node', { style: { color: null } }, node({ color: 'red' }), parse)).toEqual({ style: undefined });
    expect(mergeLooks('node', { style: null }, undefined, parse)).toEqual({ style: undefined });
    const edge: Edge = { id: 'e', source: 'a', target: 'b', markerEnd: { type: 'arrow' }, markerStart: 'mine' };
    const markerStart = { type: 'arrowclosed' };
    expect(mergeLooks('edge', { markerEnd: null, markerStart, labelShowBg: false }, edge, parse)).toEqual({
      markerEnd: undefined,
      markerStart,
      labelShowBg: false,
    });
  });
});
