import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';

import { errorMessages, infiniteExtent } from '../model/index.js';
import type { EdgeBase, InternalNode, NodeBase, NodeConnection, NodeGeometry } from '../model/index.js';
import { checkProperty } from '../testing/property.js';
import * as graph from './index.js';

const node = (id: string, fields: Partial<NodeBase> = {}): NodeBase => ({
  id,
  position: { x: 0, y: 0 },
  data: {},
  ...fields,
});
const edge = (id: string, source: string, target: string, fields: Partial<EdgeBase> = {}): EdgeBase => ({
  id,
  source,
  target,
  ...fields,
});
const options: graph.NodeGeometryOptions = {
  nodeOrigin: [0, 0],
  nodeExtent: infiniteExtent,
  elevateNodesOnSelect: true,
  zIndexMode: 'basic',
};
const resolve = (user: NodeBase, parent?: NodeGeometry, more: Partial<graph.NodeGeometryOptions> = {}): NodeGeometry =>
  graph.resolveNodeGeometry(user, parent, { ...options, ...more });

/** Internal nodes of a list in which parents come first. */
function lookupOf(...nodes: NodeBase[]): Map<string, InternalNode<NodeBase>> {
  const geometry = new Map<string, NodeGeometry>();
  return new Map(
    nodes.map((user) => {
      const own = resolve(user, geometry.get(user.parentId ?? ''));
      geometry.set(user.id, own);
      return [user.id, graph.toInternalNode(user, own)];
    }),
  );
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/** A map that counts every way of reading or writing it. */
class CountingMap<Value> extends Map<string, Value> {
  calls = 0;
  override get(key: string): Value | undefined {
    this.calls += 1;
    return super.get(key);
  }
  override set(key: string, value: Value): this {
    this.calls += 1;
    return super.set(key, value);
  }
  override has(key: string): boolean {
    this.calls += 1;
    return super.has(key);
  }
  override delete(key: string): boolean {
    this.calls += 1;
    return super.delete(key);
  }
  override [Symbol.iterator](): never {
    throw new Error('iterated the whole index');
  }
  override entries = (): never => this[Symbol.iterator]();
  override keys = (): never => this[Symbol.iterator]();
  override values = (): never => this[Symbol.iterator]();
  override forEach = (): never => this[Symbol.iterator]();
}

/** Random hierarchies in any order, as the parent of each node by number, and a node that is picked. */
const hierarchies = fc
  .array(fc.record({ parent: fc.nat(), root: fc.boolean(), selected: fc.boolean(), order: fc.nat() }), {
    minLength: 1,
    maxLength: 25,
  })
  .map((entries) =>
    entries
      .map(({ parent, root, selected, order }, index) => ({
        order,
        node: node(`n${String(index)}`, {
          selected,
          ...(root || index === 0 ? {} : { parentId: `n${String(parent % index)}` }),
        }),
      }))
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.node),
  );

describe('resolveNodeGeometry', () => {
  it('gives position, size, bounds and z as one value', () => {
    const user = deepFreeze(
      node('a', { position: { x: 10, y: 20 }, origin: [0.5, 1], zIndex: 3, measured: { width: 40, height: 30 } }),
    );
    expect(resolve(user, undefined, { isParent: true })).toEqual({
      positionAbsolute: { x: -10, y: -10 },
      dimensions: { width: 40, height: 30 },
      bounds: { x: -10, y: -10, x2: 30, y2: 20 },
      z: 3,
      isParent: true,
      parentId: undefined,
      rootParentIndex: undefined,
    });
  });

  it('takes the measured size, then the explicit size, then the initial size', () => {
    const sizes = { initialWidth: 1, initialHeight: 1, height: 2, measured: { width: 3 } };
    expect(resolve(node('a', sizes)).dimensions).toEqual({ width: 3, height: 2 });
    expect(resolve(node('a', { initialWidth: 1 })).dimensions).toEqual({ width: 1, height: 0 });
  });

  it('clamps the absolute position to every extent and leaves the position of the node alone', () => {
    const parent = resolve(node('p', { position: { x: 100, y: 100 }, width: 50, height: 50 }));
    const child = (extent: NonNullable<NodeBase['extent']> | null): NodeBase =>
      deepFreeze(node('c', { parentId: 'p', position: { x: 45, y: -5 }, width: 10, height: 10, extent }));
    expect(resolve(child(null), parent).positionAbsolute).toEqual({ x: 145, y: 95 });
    expect(resolve(child('parent'), parent).positionAbsolute).toEqual({ x: 140, y: 100 });
    const own = child([
      [0, 0],
      [20, 20],
    ]);
    expect(resolve(own, parent).positionAbsolute).toEqual({ x: 110, y: 100 });
    // Without its parent it is placed like a root, and its own extent is absolute.
    expect(resolve(own).positionAbsolute).toEqual({ x: 10, y: 0 });
    const nodeExtent: graph.NodeGeometryOptions['nodeExtent'] = [
      [0, 0],
      [120, 120],
    ];
    expect(resolve(child(null), parent, { nodeExtent }).positionAbsolute).toEqual({ x: 110, y: 95 });
    expect(own.position).toEqual({ x: 45, y: -5 });
  });

  it('raises a selected node by 1000, except in manual mode or when elevation is off', () => {
    const selected = node('a', { selected: true, zIndex: 5 });
    expect(resolve(selected).z).toBe(1005);
    expect(resolve(selected, undefined, { zIndexMode: 'auto' }).z).toBe(1005);
    expect(resolve(selected, undefined, { zIndexMode: 'manual' }).z).toBe(5);
    expect(resolve(selected, undefined, { elevateNodesOnSelect: false }).z).toBe(5);
  });

  it('puts a child above its parent', () => {
    const parent = resolve(node('p', { zIndex: 5 }));
    const z = (zIndex: number): number => resolve(node('c', { parentId: 'p', zIndex }), parent).z;
    expect([z(0), z(5), z(5.5), z(9)]).toEqual([6, 6, 5.5, 9]);
  });

  it('steps root parents apart by 10, in auto mode only', () => {
    const list = [node('a'), node('a1', { parentId: 'a' }), node('b'), node('b1', { parentId: 'b' }), node('c')];
    const indexes = graph.indexRootParents(list);
    expect([...indexes]).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
    const inMode = (zIndexMode: 'auto' | 'basic'): NodeGeometry =>
      resolve(node('b'), undefined, { zIndexMode, rootParentIndex: indexes.get('b') });
    expect(inMode('auto')).toMatchObject({ z: 20, rootParentIndex: 2 });
    expect(inMode('basic')).toMatchObject({ z: 0, rootParentIndex: undefined });
    // The number belongs to root parents; a child gets its z from its parent.
    const nested = resolve(node('n', { parentId: 'b' }), inMode('auto'), { zIndexMode: 'auto', rootParentIndex: 2 });
    expect(nested).toMatchObject({ z: 21, rootParentIndex: undefined });
  });

  it('returns the identical object when nothing changed, whatever the identity of the inputs', () => {
    const parentNode = node('p', { position: { x: 5, y: 5 }, selected: true });
    const childNode = node('c', { parentId: 'p', position: { x: 1, y: 2 }, width: 10, height: 10 });
    const parent = resolve(parentNode, undefined, { isParent: true });
    const child = resolve(childNode, parent);
    const parentAgain = resolve(structuredClone(parentNode), undefined, { isParent: true, previous: parent });
    expect(parentAgain).toBe(parent);
    expect(
      resolve({ ...structuredClone(childNode), data: { label: 'new' } }, structuredClone(parent), { previous: child }),
    ).toBe(child);
    const broken = resolve(node('x', { position: { x: NaN, y: 0 } }));
    expect(resolve(node('x', { position: { x: NaN, y: 0 } }), undefined, { previous: broken })).toBe(broken);
  });

  it.each<[string, Partial<NodeBase>, Partial<graph.NodeGeometryOptions>]>([
    ['x', { position: { x: 2, y: 1 } }, {}],
    ['y', { position: { x: 1, y: 2 } }, {}],
    ['width', { width: 11 }, {}],
    ['height', { height: 11 }, {}],
    ['z', { zIndex: 1 }, {}],
    ['parentId', { parentId: 'q' }, {}],
    ['isParent', {}, { isParent: true }],
    ['rootParentIndex', { zIndex: -10 }, { zIndexMode: 'auto', rootParentIndex: 1 }],
  ])('returns a new value when %s changed, and does not touch the old one', (_, fields, changed) => {
    const base: Partial<NodeBase> = { position: { x: 1, y: 1 }, width: 10, height: 10 };
    const previous = deepFreeze(resolve(node('a', base)));
    const next = resolve(node('a', { ...base, ...fields }), undefined, { ...changed, previous });
    expect(next).not.toBe(previous);
    expect(next).toEqual(resolve(node('a', { ...base, ...fields }), undefined, changed));
  });

  it('reads one node and the geometry of its parent, however many nodes there are', () => {
    const reads = new Map<string, number>();
    const nodes = Array.from(
      { length: 1000 },
      (_, index) =>
        new Proxy(node(`n${String(index)}`, index === 0 ? {} : { parentId: 'n0' }), {
          get(target, key) {
            reads.set(target.id, (reads.get(target.id) ?? 0) + 1);
            return Reflect.get(target, key) as unknown;
          },
        }),
    );
    const [parentNode, child] = nodes;
    if (!parentNode || !child) throw new Error('two nodes were made');
    const parent = resolve(parentNode);
    reads.clear();
    const geometry = resolve(child, parent);
    expect([...reads.keys()]).toEqual(['n1']);
    reads.clear();
    // Moving one node touches its own geometry; a sibling is not involved.
    expect(resolve({ ...child, position: { x: 1, y: 1 } }, parent, { previous: geometry })).not.toBe(geometry);
    expect([...reads.keys()]).toEqual(['n1']);
  });
});

describe('the hierarchy index', () => {
  it('answers as a scan of the whole list does', () =>
    checkProperty(
      fc.property(hierarchies, (nodes) => {
        const index = graph.indexChildren(nodes);
        const lookup = new Map(nodes.map((user) => [user.id, user]));
        const parentsOf = (user: NodeBase): NodeBase[] => {
          const parent = nodes.find((other) => other.id === user.parentId);
          return parent ? [parent, ...parentsOf(parent)] : [];
        };
        for (const user of nodes) {
          const { id } = user;
          const ancestors = parentsOf(user);
          const scan = (test: (other: NodeBase) => boolean): string[] => nodes.filter(test).map((other) => other.id);
          expect(graph.getChildIds(id, index)).toEqual(scan((other) => other.parentId === id));
          expect(graph.getDescendantIds(id, index).sort()).toEqual(
            scan((other) => parentsOf(other).some((parent) => parent.id === id)).sort(),
          );
          expect(graph.getAncestorIds(id, lookup)).toEqual(ancestors.map((other) => other.id));
          expect(graph.getNodeDepth(id, lookup)).toBe(ancestors.length);
          expect(graph.isAncestorSelected(id, lookup)).toBe(ancestors.some((other) => other.selected));
        }
      }),
    ));

  it('equals a new index after nodes were removed, added and moved to other parents', () =>
    checkProperty(
      fc.property(hierarchies, hierarchies, (before, after) => {
        const contents = (index: graph.ChildIndex) =>
          [...index].map(([id, children]) => [id, [...children].sort()]).sort();
        const index = graph.indexChildren(before);
        graph.updateChildIndex(index, after, before);
        expect(contents(index)).toEqual(contents(graph.indexChildren(after)));
      }),
    ));

  it('is updated for one node without a look at the others', () => {
    const count = (size: number): number => {
      const index = new CountingMap<ReadonlySet<string>>();
      const nodes = Array.from({ length: size }, (_, i) => node(`c${String(i)}`, { parentId: `p${String(i % 100)}` }));
      graph.updateChildIndex(index, nodes);
      const [untouched, from] = [index.get('p3'), index.get('p1')];
      index.calls = 0;
      graph.updateChildIndex(index, [node('new', { parentId: 'p1' })]);
      graph.updateChildIndex(index, [node('new', { parentId: 'p2' })], [node('new', { parentId: 'p1' })]);
      graph.updateChildIndex(index, [], [node('new', { parentId: 'p2' })]);
      const { calls } = index;
      expect(index.get('p3')).toBe(untouched);
      expect(index.get('p1')).toEqual(from);
      return calls;
    };
    expect(count(10_000)).toBe(count(200));
    expect(count(200)).toBeLessThan(30);
  });

  it('keeps the set of a parent whose children are the same, and earlier sets as they were', () => {
    const index = graph.indexChildren([node('a', { parentId: 'p' })]);
    const before = index.get('p');
    graph.updateChildIndex(
      index,
      [node('a', { parentId: 'p' }), node('root')],
      [node('x', { parentId: 'p' }), node('root')],
    );
    expect(index.get('p')).toBe(before);
    graph.updateChildIndex(index, [node('b', { parentId: 'p' }), node('c', { parentId: 'p' })]);
    expect([before?.size, graph.getChildIds('p', index)]).toEqual([1, ['a', 'b', 'c']]);
    graph.updateChildIndex(
      index,
      [node('d', { parentId: 'p' })],
      ['a', 'b', 'c'].map((id) => node(id, { parentId: 'p' })),
    );
    expect(graph.getChildIds('p', index)).toEqual(['d']);
    graph.updateChildIndex(index, [], [node('d', { parentId: 'p' })]);
    expect(index.size).toBe(0);
  });

  it('has an answer for unknown nodes, missing parents and cycles', () => {
    const list = [node('a', { parentId: 'b' }), node('b', { parentId: 'a' }), node('o', { parentId: 'gone' })];
    const lookup = new Map(list.map((user) => [user.id, user]));
    const index = graph.indexChildren(list);
    expect(graph.getChildIds('x', index)).toEqual([]);
    expect(graph.getDescendantIds('a', index)).toEqual(['b']);
    expect(graph.getAncestorIds('a', lookup)).toEqual(['b']);
    expect(graph.getAncestorIds('o', lookup)).toEqual([]);
    expect(graph.getAncestorIds('x', lookup)).toEqual([]);
    expect(graph.indexRootParents(list).size).toBe(0);
  });

  it('numbers root parents for a chain of any length in reverse order', () => {
    const chain = Array.from({ length: 50_000 }, (_, i) =>
      node(`n${String(i)}`, i === 0 ? {} : { parentId: `n${String(i - 1)}` }),
    ).reverse();
    expect([...graph.indexRootParents(chain)]).toEqual([['n0', 1]]);
  });
});

describe('expandParents', () => {
  const parent = node('p', { position: { x: 100, y: 100 }, width: 100, height: 100 });
  const sibling = node('s', { parentId: 'p', position: { x: 10, y: 10 } });
  const child = node('c', { parentId: 'p', position: { x: -20, y: 50 }, width: 50, height: 10 });

  it('moves the parent and holds its other children in place when it grows to the left', () => {
    const lookup = deepFreeze(lookupOf(parent, sibling, child));
    const rect = { x: 80, y: 150, width: 50, height: 10 };
    const changes = graph.expandParents(deepFreeze([{ id: 'c', parentId: 'p', rect }]), lookup);
    expect(changes).toEqual([
      { id: 'p', type: 'position', position: { x: 80, y: 100 } },
      { id: 's', type: 'position', position: { x: 30, y: 10 } },
      { id: 'p', type: 'dimensions', setAttributes: true, dimensions: { width: 120, height: 100 } },
    ]);
  });

  it('has nothing to change for a child inside its parent or without one', () => {
    const rect = { x: 110, y: 110, width: 10, height: 10 };
    const children = [
      { id: 'c', parentId: 'p', rect },
      { id: 'o', parentId: 'gone', rect },
    ];
    expect(graph.expandParents(children, lookupOf(parent, sibling, child))).toEqual([]);
  });
});

describe('validateGraph', () => {
  const codes = (nodes: NodeBase[], edges: EdgeBase[] = []): [string, ...string[]][] =>
    graph.validateGraph(nodes, edges).map(({ code, kind, ids }) => [`${kind} ${code}`, ...ids]);

  it('finds nothing wrong with a sound graph', () => {
    expect(codes([node('p'), node('c', { parentId: 'p' })], [edge('e', 'p', 'c')])).toEqual([]);
  });

  it('reports duplicate ids once per id', () => {
    const nodes = [node('a'), node('a'), node('a'), node('b')];
    const edges = [edge('e', 'a', 'b'), edge('e', 'b', 'a')];
    expect(codes(nodes, edges)).toEqual([
      ['node 101', 'a'],
      ['edge 101', 'e'],
    ]);
  });

  it('reports a child before its parent and a missing parent', () => {
    expect(codes([node('c', { parentId: 'p' }), node('p'), node('o', { parentId: 'gone' })])).toEqual([
      ['node 105', 'c', 'p'],
      ['node 104', 'o', 'gone'],
    ]);
  });

  it('reports every cycle once, and the nodes that hang on it not at all', () => {
    const nodes = [
      node('x', { parentId: 'a' }),
      node('a', { parentId: 'b' }),
      node('b', { parentId: 'a' }),
      node('self', { parentId: 'self' }),
      node('y', { parentId: 'b' }),
    ];
    expect(codes(nodes)).toEqual([
      ['node 105', 'x', 'a'],
      ['node 103', 'a', 'b', 'a'],
      ['node 103', 'self', 'self'],
    ]);
  });

  it('reports an edge without a source or a target', () => {
    const broken = { id: 'f', source: 'a' } as EdgeBase;
    expect(codes([node('a')], [edge('e', '', 'a'), broken])).toEqual([
      ['edge 006', 'e'],
      ['edge 006', 'f'],
    ]);
  });

  it('never throws, whatever the lists contain', () =>
    checkProperty(
      fc.property(
        fc.array(fc.oneof(fc.anything(), fc.record({ id: fc.anything(), parentId: fc.anything() }))),
        fc.array(fc.oneof(fc.anything(), fc.record({ id: fc.anything() }))),
        (nodes, edges) => {
          expect(Array.isArray(graph.validateGraph(nodes as NodeBase[], edges as EdgeBase[]))).toBe(true);
        },
      ),
    ));
});

describe('node positions', () => {
  it('reports an unknown node and a node that was not measured', () => {
    const onError = vi.fn();
    const nodeLookup = lookupOf(node('a'));
    const at = { x: 1, y: 2 };
    const unknown = graph.calculateNodePosition({ nodeId: 'x', nextPosition: at, nodeLookup, onError });
    expect(unknown).toEqual({ position: at, positionAbsolute: at });
    expect(onError.mock.calls).toEqual([['012', errorMessages.error012('x')]]);
    graph.calculateNodePosition({ nodeId: 'a', nextPosition: at, nodeLookup, onError });
    expect(onError).toHaveBeenLastCalledWith('015', errorMessages.error015());
    // Without a listener it only answers.
    expect(graph.calculateNodePosition({ nodeId: 'x', nextPosition: at, nodeLookup })).toEqual(unknown);
    expect(graph.calculateNodePosition({ nodeId: 'a', nextPosition: at, nodeLookup })).toEqual(unknown);
  });

  it('reports a parent extent without a parent', () => {
    const onError = vi.fn();
    const orphan = lookupOf(node('a', { extent: 'parent' }));
    const internal = orphan.get('a');
    if (!internal) throw new Error('the node was made');
    expect(graph.getNodeExtent(internal, orphan, infiniteExtent, onError)).toEqual(infiniteExtent);
    expect(graph.getNodeExtent(internal, orphan, infiniteExtent)).toEqual(infiniteExtent);
    expect(onError.mock.calls).toEqual([['005', errorMessages.error005()]]);
  });

  it('does not hold a node inside a parent without a size', () => {
    const nodeLookup = lookupOf(
      node('p'),
      node('a', { parentId: 'p', extent: 'parent', measured: { width: 1, height: 1 } }),
    );
    const nextPosition = { x: 500, y: 500 };
    const result = graph.calculateNodePosition({ nodeId: 'a', nextPosition, nodeLookup });
    expect(result).toEqual({ position: nextPosition, positionAbsolute: nextPosition });
  });

  it('gives a node the position in its new parent that keeps it where it is', () =>
    checkProperty(
      fc.property(
        fc.record({ x: fc.integer({ min: -1000, max: 1000 }), y: fc.integer({ min: -1000, max: 1000 }) }),
        fc.constantFrom('q', null, undefined),
        (position, parentId) => {
          const user = deepFreeze(node('a', { parentId: 'p', position, origin: [0.5, 1], width: 20, height: 10 }));
          const others = [node('p', { position: { x: 7, y: 9 } }), node('q', { position: { x: -30, y: 40 } })];
          const before = lookupOf(...others, user);
          const moved = graph.changeParent(user, parentId, before);
          expect(moved.parentId).toBe(parentId ?? undefined);
          expect('parentId' in moved).toBe(typeof parentId === 'string');
          const after = lookupOf(...others, moved);
          expect(after.get('a')?.internals.positionAbsolute).toEqual(before.get('a')?.internals.positionAbsolute);
        },
      ),
    ));

  it('changes nothing for an unknown parent, for itself as the parent and for an unknown node', () => {
    const user = node('a', { parentId: 'p' });
    const lookup = lookupOf(node('p'), user);
    expect(graph.changeParent(user, 'gone', lookup)).toBe(user);
    expect(graph.changeParent(user, 'a', lookup)).toBe(user);
    const unknown = node('x');
    expect(graph.changeParent(unknown, 'p', lookup)).toBe(unknown);
  });
});

describe('getElementsToRemove', () => {
  it('keeps what is not deletable, and everything below it', () => {
    const nodes = [
      node('a'),
      node('b', { parentId: 'a', deletable: false }),
      node('c', { parentId: 'b' }),
      node('d', { parentId: 'a' }),
      node('e', { parentId: 'd' }),
    ];
    const edges = [
      edge('named', 'b', 'c'),
      edge('attached', 'e', 'c'),
      edge('kept', 'a', 'c', { deletable: false }),
      edge('other', 'c', 'b'),
    ];
    const removed = graph.getElementsToRemove({
      nodesToRemove: [{ id: 'a' }],
      edgesToRemove: [{ id: 'named' }],
      nodes,
      edges,
    });
    expect(removed.nodes.map(({ id }) => id)).toEqual(['a', 'd', 'e']);
    expect(removed.edges.map(({ id }) => id)).toEqual(['attached', 'named']);
  });
});

describe('the connection index', () => {
  const ab = edge('ab', 'a', 'b', { sourceHandle: 'out' });

  it('files a connection by node, by handle type and by handle', () => {
    const lookup = new Map<string, ReadonlyMap<string, NodeConnection>>();
    graph.updateConnectionLookup(lookup, [ab]);
    expect([...lookup.keys()]).toEqual(['a', 'a-source', 'a-source-out', 'b', 'b-target']);
    const connection = { edgeId: 'ab', source: 'a', target: 'b', sourceHandle: 'out', targetHandle: null };
    for (const connections of lookup.values()) expect([...connections.values()]).toEqual([connection]);
    graph.updateConnectionLookup(lookup, [], [ab, edge('gone', 'a', 'x')]);
    expect(lookup.size).toBe(0);
  });

  it('is updated for one edge without a look at the others', () => {
    const count = (size: number): number => {
      const lookup = new CountingMap<ReadonlyMap<string, NodeConnection>>();
      const edges = Array.from({ length: size }, (_, i) => edge(`e${String(i)}`, `s${String(i)}`, `t${String(i)}`));
      graph.updateConnectionLookup(lookup, edges);
      const untouched = lookup.get('s0');
      const before = lookup.get('s1');
      lookup.calls = 0;
      const added = edge('new', 's1', 't2');
      graph.updateConnectionLookup(lookup, [added]);
      graph.updateConnectionLookup(lookup, [], [added]);
      const { calls } = lookup;
      expect(lookup.get('s0')).toBe(untouched);
      // The state read before is a snapshot: it was replaced and not changed.
      expect(lookup.get('s1')).not.toBe(before);
      expect(lookup.get('s1')).toEqual(before);
      return calls;
    };
    expect(count(10_000)).toBe(count(10));
    expect(count(10)).toBeLessThan(40);
  });

  it('compares two states of a key', () => {
    const connection: NodeConnection = {
      edgeId: 'e',
      source: 'a',
      target: 'b',
      sourceHandle: null,
      targetHandle: null,
    };
    const state = new Map([['k', connection]]);
    expect(graph.areConnectionMapsEqual()).toBe(true);
    expect(graph.areConnectionMapsEqual(state)).toBe(false);
    expect(graph.areConnectionMapsEqual(undefined, state)).toBe(false);
    expect(graph.areConnectionMapsEqual(state, new Map(state))).toBe(true);
    expect(graph.areConnectionMapsEqual(state, new Map([['k', { ...connection }]]))).toBe(false);
    expect(graph.areConnectionMapsEqual(state, new Map())).toBe(false);

    const callback = vi.fn();
    graph.handleConnectionChange(state, new Map([['k', { ...connection }]]), callback);
    expect(callback).not.toHaveBeenCalled();
    graph.handleConnectionChange(state, new Map());
    graph.handleConnectionChange(state, new Map(), callback);
    expect(callback.mock.calls).toEqual([[[connection]]]);
  });
});

describe('toInternalNode', () => {
  it('has the upstream shape and shares nothing that upstream mutates', () => {
    const user = deepFreeze(node('a', { position: { x: 1, y: 2 }, measured: { width: 10 } }));
    const handleBounds = { source: [], target: null };
    const view = graph.toInternalNode(user, resolve(user), handleBounds);
    expect(view).toEqual({
      ...user,
      internals: { positionAbsolute: { x: 1, y: 2 }, z: 0, isParent: false, userNode: user, handleBounds },
    });
    expect(view.internals.userNode).toBe(user);
    expect(graph.toInternalNode(node('b'), resolve(node('b'))).measured).toEqual({});
  });
});
