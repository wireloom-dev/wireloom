import { describe, expect, it } from 'vitest';

import type { Edge, Node, NodeChange } from '../model/index.js';
import {
  addChange,
  applyChangesToMap,
  applyEdgeChanges,
  applyNodeChanges,
  dataChange,
  dimensionChange,
  EdgeChangeset,
  invert,
  NodeChangeset,
  positionChange,
  removeChange,
  replaceChange,
  selectionChange,
  updateChange,
} from './index.js';

const node = (id: string, more: Partial<Node> = {}): Node => ({ id, position: { x: 0, y: 0 }, data: {}, ...more });
const edge = (id: string, more: Partial<Edge> = {}): Edge => ({ id, source: 'a', target: 'b', ...more });
const ids = (elements: readonly { id: string }[]): string[] => elements.map(({ id }) => id);

describe('applyNodeChanges', () => {
  const [a, b, c] = [node('a'), node('b'), node('c')];

  it('applies the changes of a node in their order, and a remove wins over all of them', () => {
    const later = positionChange('a', { x: 2, y: 2 });
    expect(applyNodeChanges([a], [positionChange('a', { x: 1, y: 1 }), later])).toEqual([
      node('a', { position: { x: 2, y: 2 } }),
    ]);
    expect(applyNodeChanges([a, b], [removeChange('a'), later, replaceChange(node('a'))])).toEqual([b]);
  });

  it('applies changes after a replace to the new node', () => {
    const next = node('a', { zIndex: 5 });
    const [result] = applyNodeChanges(
      [a],
      [selectionChange('a', true), replaceChange(next), dataChange('a', { n: 1 })],
    );
    expect(result).toEqual({ ...next, data: { n: 1 } });
    expect(next.data).toEqual({});
  });

  it('sets width and height only when setAttributes asks for it', () => {
    const measured = { width: 10, height: 20 };
    const change = dimensionChange('a', measured);
    expect(applyNodeChanges([a], [change])[0]).toEqual({ ...a, measured });
    expect(applyNodeChanges([a], [{ ...change, setAttributes: true }])[0]).toEqual({ ...a, measured, ...measured });
    expect(applyNodeChanges([a], [{ ...change, setAttributes: 'width' }])[0]).toEqual({ ...a, measured, width: 10 });
    expect(applyNodeChanges([a], [{ ...change, setAttributes: 'height' }])[0]).toEqual({ ...a, measured, height: 20 });
    expect(applyNodeChanges([a], [{ id: 'a', type: 'dimensions', resizing: false }])[0]).toEqual({
      ...a,
      resizing: false,
    });
  });

  it('sets position and dragging, each only when it is there', () => {
    expect(applyNodeChanges([a], [{ id: 'a', type: 'position', dragging: true }])[0]).toEqual({ ...a, dragging: true });
  });

  it('keeps the identity and the place of a node without a change', () => {
    const result = applyNodeChanges([a, b, c], [selectionChange('b', true)]);
    expect(ids(result)).toEqual(['a', 'b', 'c']);
    expect(result[0]).toBe(a);
    expect(result[2]).toBe(c);
  });

  it('inserts an added node at its index, after the removals', () => {
    const add = (id: string, index: number): NodeChange => ({ ...addChange(node(id)), index });
    expect(ids(applyNodeChanges([a, b, c], [add('x', 1), addChange(node('y')), add('z', 0)]))).toEqual([
      'z',
      'a',
      'x',
      'b',
      'c',
      'y',
    ]);
    expect(ids(applyNodeChanges([a, b, c], [add('x', 1), removeChange('a')]))).toEqual(['b', 'x', 'c']);
  });

  it('does not add a node twice', () => {
    const other = node('a', { zIndex: 1 });
    expect(applyNodeChanges([a], [addChange(other)])).toEqual([a]);
    expect(applyNodeChanges([], [addChange(a), addChange(other)])).toEqual([other]);
  });
});

describe('a handler written for React Flow 13', () => {
  it('compiles and behaves the same', () => {
    type AppNode = Node<{ label: string }, 'app'>;
    const extra: AppNode = { id: 'extra', type: 'app', position: { x: 5, y: 5 }, data: { label: 'new' } };

    const onNodesChange = (changes: NodeChangeset<AppNode>): void => {
      for (const change of changes.getByType('position')) {
        if (change.dragging) changes.remove(change);
      }
      if (changes.getNewNodes().length === 0) changes.add({ id: extra.id, type: 'add', item: extra });
    };

    const nodes: AppNode[] = [{ id: 'a', type: 'app', position: { x: 0, y: 0 }, data: { label: 'a' } }];
    const changes = new NodeChangeset<AppNode>([
      { id: 'a', type: 'position', position: { x: 9, y: 9 }, dragging: true },
      { id: 'a', type: 'select', selected: true },
    ]);
    onNodesChange(changes);

    expect(changes.applyTo(nodes)).toEqual([{ ...nodes[0], selected: true }, extra]);
    changes.removeForNode('a');
    expect(changes.toArray()).toEqual([{ id: 'extra', type: 'add', item: extra }]);
  });

  it('reads the changes of an edge', () => {
    const changes = new EdgeChangeset([selectionChange('e', true), addChange(edge('f'))]);
    expect(changes.getForEdge('e')).toEqual([selectionChange('e', true)]);
    expect(changes.getNewEdges()).toEqual([edge('f')]);
    changes.removeForEdge('f');
    expect(changes.applyTo([edge('e')])).toEqual(applyEdgeChanges([edge('e')], [selectionChange('e', true)]));
  });
});

describe('applyChangesToMap', () => {
  /** A map that notes every way in. */
  class TracedMap extends Map<string, Node> {
    readonly calls: string[] = [];
    override get(key: string): Node | undefined {
      this.calls.push(`get ${key}`);
      return super.get(key);
    }
    override has(key: string): boolean {
      this.calls.push(`has ${key}`);
      return super.has(key);
    }
    override set(key: string, value: Node): this {
      // The constructor of Map calls this method before the field exists.
      (this.calls as string[] | undefined)?.push(`set ${key}`);
      return super.set(key, value);
    }
    override delete(key: string): boolean {
      this.calls.push(`delete ${key}`);
      return super.delete(key);
    }
    override get size(): number {
      throw new Error('the size was read');
    }
    override forEach(): void {
      throw new Error('every entity was visited');
    }
    override entries(): never {
      throw new Error('every entity was visited');
    }
    override keys(): never {
      throw new Error('every entity was visited');
    }
    override values(): never {
      throw new Error('every entity was visited');
    }
    override [Symbol.iterator](): never {
      throw new Error('every entity was visited');
    }
  }

  const changes: NodeChange[] = [
    positionChange('n1', { x: 1, y: 1 }),
    selectionChange('n2', true),
    removeChange('n3'),
    addChange(node('new')),
    updateChange<Node>('missing', { zIndex: 1 }),
  ];

  /** The map is the only way to the entities, so equal calls on it are equal work and equal allocations. */
  it('does the same work and creates the same entities for 10 and for 10,000 entities', () => {
    const run = (size: number): { calls: string[]; created: string[] } => {
      const before = Array.from({ length: size }, (_, index) => node(`n${String(index)}`));
      const map = new TracedMap();
      for (const entity of before) map.set(entity.id, entity);
      map.calls.length = 0;
      applyChangesToMap(map, changes);
      const calls = [...map.calls];
      const known = new Set(before);
      const after = [...before.map(({ id }) => id), 'new', 'missing'].flatMap((id) => map.get(id) ?? []);
      return { calls, created: after.filter((entity) => !known.has(entity)).map(({ id }) => id) };
    };
    const small = run(10);
    const large = run(10_000);
    expect(large).toEqual(small);
    expect(large.created).toEqual(['n1', 'n2', 'new']);
    expect(large.calls.length).toBeLessThanOrEqual(changes.length * 2);
  });

  it('moves an entity whose id changes to its new key, also when two swap', () => {
    const map = new Map([node('a', { zIndex: 1 }), node('b', { zIndex: 2 })].map((entity) => [entity.id, entity]));
    applyChangesToMap(map, [updateChange('a', { id: 'b' }), updateChange('b', { id: 'a' })]);
    expect(map.get('b')?.zIndex).toBe(1);
    expect(map.get('a')?.zIndex).toBe(2);
    expect(map.size).toBe(2);
  });
});

describe('invert', () => {
  it('inverts a removal to an add with the old value at the old index', () => {
    const nodes = [node('a'), node('b', { zIndex: 3 }), node('c')];
    expect(invert([removeChange('b')], nodes)).toEqual([{ id: 'b', type: 'add', item: nodes[1], index: 1 }]);
  });

  it('inverts an add to a removal, and an add of a node that exists to nothing', () => {
    expect(invert([addChange(node('b'))], [node('a')])).toEqual([removeChange('b')]);
    expect(invert([addChange(node('a'))], [node('a')])).toEqual([]);
    expect(invert([addChange(node('b')), removeChange('b')], [node('a')])).toEqual([]);
  });

  it('writes the old value back with the same type of change', () => {
    const measured = { width: 1, height: 2 };
    const before = node('a', { dragging: false, selected: false, zIndex: 1, measured, width: 1, height: 9 });
    const changes: NodeChange[] = [
      { id: 'a', type: 'position', position: { x: 5, y: 5 }, dragging: true },
      selectionChange('a', true),
      { id: 'a', type: 'dimensions', dimensions: { width: 7, height: 8 }, setAttributes: true },
      updateChange<Node>('a', { zIndex: 2 }),
      dataChange('a', { n: 1 }),
    ];
    expect(invert(changes, [before])).toEqual([
      selectionChange('a', false),
      { id: 'a', type: 'position', position: { x: 0, y: 0 }, dragging: false },
      { id: 'a', type: 'dimensions', dimensions: measured, setAttributes: 'width' },
      updateChange<Node>('a', { zIndex: 1, height: 9 }),
      dataChange('a', {}, true),
    ]);
  });

  it('takes a field that was absent away again and leaves the others alone', () => {
    const before = node('a');
    const undo = invert([selectionChange('a', true)], [before]);
    expect(undo).toEqual([{ id: 'a', type: 'update', item: {}, unset: ['selected'] }]);
    const moved = node('a', { position: { x: 5, y: 5 }, selected: true });
    expect(applyNodeChanges([moved], undo)).toStrictEqual([node('a', { position: { x: 5, y: 5 } })]);
    expect(invert([dataChange('e', { n: 1 })], [edge('e')])).toEqual([
      { id: 'e', type: 'update', item: {}, unset: ['data'] },
    ]);
  });

  it('replaces the whole element when a field was there without a value', () => {
    const before = Object.assign<Node, object>(node('a'), { selected: undefined });
    expect(invert([selectionChange('a', true)], [before])).toEqual([replaceChange(before)]);
    const bare = Object.assign<Edge, object>(edge('e'), { data: undefined });
    expect(invert([dataChange('e', { n: 1 })], [bare])).toEqual([replaceChange(bare)]);
  });

  it('leaves out what changes nothing', () => {
    expect(invert([selectionChange('a', true)], [node('a', { selected: true })])).toEqual([]);
    expect(invert([selectionChange('missing', true)], [node('a')])).toEqual([]);
  });

  it('finds an element under the id its change gave it', () => {
    const nodes = [node('a'), node('b')];
    const changes = [updateChange<Node>('a', { id: 'c' }), replaceChange(node('b', { zIndex: 1 }))];
    const after = applyNodeChanges(nodes, changes);
    expect(ids(after)).toEqual(['c', 'b']);
    expect(applyNodeChanges(after, invert(changes, nodes))).toStrictEqual(nodes);
  });
});
