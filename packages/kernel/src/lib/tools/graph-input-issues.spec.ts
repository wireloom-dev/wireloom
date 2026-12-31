import { describe, expect, it } from 'vitest';
import type { Node } from '../model/index.js';
import { graphInputIssues } from './index.js';

const a: Node = { id: 'a', type: 'task', position: { x: 0, y: 0 }, data: {} };
const known = [{ type: 'task' }, { type: 'default' }];
const paths = (input: object, isNew = false, types: readonly { type: string }[] | undefined = known) =>
  graphInputIssues(input, {
    isNew,
    types: () => types,
    find: (kind, id) => (kind === 'nodes' && id === 'a' ? a : undefined),
  }).map(({ path }) => path);

describe('graphInputIssues', () => {
  it('names the place of each problem in the input', () => {
    const bad = { style: { position: 'fixed' } };
    expect(paths({ nodes: [{}, bad], edges: [bad] }, true)).toEqual([
      '/nodes/1/style/position',
      '/edges/0/style/position',
    ]);
    expect(paths({ add: { nodes: [{ type: 'x' }] }, update: { nodes: [{ id: 'a', type: 'x' }] }, remove: {} })).toEqual(
      ['/add/nodes/0/type', '/update/nodes/0/type'],
    );
  });

  it('says nothing of the type of an element that is not there, or when nobody knows the types', () => {
    expect(paths({ nodes: [{ id: 'gone', type: 'x' }] })).toEqual([]);
    const all = graphInputIssues({ nodes: [{ type: 'x' }] }, { isNew: true, types: () => undefined, find: () => a });
    expect(all).toEqual([]);
  });
});
