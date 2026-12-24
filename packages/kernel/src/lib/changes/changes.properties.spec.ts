/* What holds for every graph and every list of changes. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { CommittedTransaction, Edge, EdgeChange, Node, NodeChange, Transaction } from '../model/index.js';
import { checkProperty } from '../testing/property.js';
import {
  applyChangesToMap,
  applyEdgeChanges,
  applyNodeChanges,
  coalesce,
  createTransaction,
  invert,
  mergeTransactions,
} from './index.js';

const RUNS = { numRuns: 1000 };
/** Few ids, so that changes meet the same element often. */
const POOL = ['a', 'b', 'c', 'd', 'e', 'f'];

/** `fc.record` that makes only ordinary objects, as `structuredClone` and JSON give them back. */
const record = <T, K extends keyof T = keyof T>(
  model: { [Key in keyof T]: fc.Arbitrary<T[Key]> },
  constraints: { requiredKeys?: K[] } = {},
): fc.Arbitrary<fc.RecordValue<T, K>> => fc.record<T, K>(model, { ...constraints, noNullPrototype: true });

const integer = fc.integer({ min: 0, max: 9 });
const flag = fc.boolean();
const position = record({ x: integer, y: integer });
const dimensions = record({ width: integer, height: integer });
const data = fc.dictionary(fc.constantFrom('p', 'q'), integer, { noNullPrototype: true });
const anyId = fc.constantFrom(...POOL);

const nodeFields = {
  position,
  data,
  selected: flag,
  dragging: flag,
  resizing: flag,
  width: integer,
  height: integer,
  measured: dimensions,
  zIndex: integer,
};
const nodeOf = (id: fc.Arbitrary<string>): fc.Arbitrary<Node> =>
  record({ id, ...nodeFields }, { requiredKeys: ['id', 'position', 'data'] });
const edgeFields = { data, selected: flag, zIndex: integer };
const edgeOf = (id: fc.Arbitrary<string>): fc.Arbitrary<Edge> =>
  record({ id, source: anyId, target: anyId, ...edgeFields }, { requiredKeys: ['id', 'source', 'target'] });

const typed = <T extends string>(type: T): fc.Arbitrary<T> => fc.constant(type);
const index = fc.integer({ min: 0, max: 7 });
const unsetOf = (...fields: string[]): fc.Arbitrary<string[]> => fc.uniqueArray(fc.constantFrom(...fields));

const sharedChanges = [
  record({ id: anyId, type: typed('select'), selected: flag }),
  record({ id: anyId, type: typed('data'), data }),
  record({ id: anyId, type: typed('data'), data, replace: fc.constant(true as const) }),
  record({ id: anyId, type: typed('remove') }),
];
const nodeChange: fc.Arbitrary<NodeChange> = fc.oneof(
  ...sharedChanges,
  record({ id: anyId, type: typed('position'), position, dragging: flag }, { requiredKeys: ['id', 'type'] }),
  record(
    {
      id: anyId,
      type: typed('dimensions'),
      dimensions,
      resizing: flag,
      setAttributes: fc.constantFrom(true, false, 'width' as const, 'height' as const),
    },
    { requiredKeys: ['id', 'type'] },
  ),
  record(
    {
      id: anyId,
      type: typed('update'),
      item: record(nodeFields, { requiredKeys: [] }),
      unset: unsetOf('selected', 'dragging', 'measured', 'width', 'zIndex'),
    },
    { requiredKeys: ['id', 'type', 'item'] },
  ),
  nodeOf(anyId).map((item) => ({ id: item.id, type: 'replace' as const, item })),
  record({ item: nodeOf(anyId), index }, { requiredKeys: ['item'] }).map((add) => ({
    ...add,
    id: add.item.id,
    type: 'add' as const,
  })),
);
const edgeChange: fc.Arbitrary<EdgeChange> = fc.oneof(
  ...sharedChanges,
  record(
    {
      id: anyId,
      type: typed('update'),
      item: record(edgeFields, { requiredKeys: [] }),
      unset: unsetOf('data', 'selected', 'zIndex'),
    },
    { requiredKeys: ['id', 'type', 'item'] },
  ),
  edgeOf(anyId).map((item) => ({ id: item.id, type: 'replace' as const, item })),
  record({ item: edgeOf(anyId), index }, { requiredKeys: ['item'] }).map((add) => ({
    ...add,
    id: add.item.id,
    type: 'add' as const,
  })),
);

const nodes = fc.uniqueArray(nodeOf(anyId), { selector: ({ id }) => id });
const edges = fc.uniqueArray(edgeOf(anyId), { selector: ({ id }) => id });
const nodeChanges = fc.array(nodeChange, { maxLength: 12 });
const edgeChanges = fc.array(edgeChange, { maxLength: 12 });

const byId = <T extends { id: string }>(elements: readonly T[]): Map<string, T> =>
  new Map(elements.map((element) => [element.id, element]));

describe('changes', () => {
  it('invert: the changes and then their inverse restore the graph exactly, order included', async () => {
    await checkProperty(
      fc.property(nodes, nodeChanges, edges, edgeChanges, (n, nc, e, ec) => {
        expect(applyNodeChanges(applyNodeChanges(n, nc), invert(nc, n))).toStrictEqual(n);
        expect(applyEdgeChanges(applyEdgeChanges(e, ec), invert(ec, e))).toStrictEqual(e);
      }),
      RUNS,
    );
  });

  it('invert: the inverse of the inverse does the changes again', async () => {
    await checkProperty(
      fc.property(nodes, nodeChanges, (n, nc) => {
        const after = applyNodeChanges(n, nc);
        const undo = invert(nc, n);
        expect(applyNodeChanges(applyNodeChanges(after, undo), invert(undo, after))).toStrictEqual(after);
      }),
      RUNS,
    );
  });

  it('the keyed apply and the array apply give the same entities and keep the same identities', async () => {
    await checkProperty(
      fc.property(nodes, nodeChanges, edges, edgeChanges, (n, nc, e, ec) => {
        const nodeMap = byId(n);
        applyChangesToMap(nodeMap, nc);
        expect(nodeMap).toStrictEqual(byId(applyNodeChanges(n, nc)));
        const edgeMap = byId(e);
        applyChangesToMap(edgeMap, ec);
        expect(edgeMap).toStrictEqual(byId(applyEdgeChanges(e, ec)));

        const named = new Set(nc.map(({ id }) => id));
        for (const node of n) if (!named.has(node.id)) expect(nodeMap.get(node.id)).toBe(node);
      }),
      RUNS,
    );
  });

  it('nothing writes into its arguments', async () => {
    await checkProperty(
      fc.property(nodes, nodeChanges, (n, nc) => {
        const copy = structuredClone({ n, nc });
        const transaction = createTransaction({ origin: 'api' }, { nodeChanges: nc });
        applyNodeChanges(n, nc);
        invert(nc, n);
        coalesce(mergeTransactions([transaction, transaction]));
        expect({ n, nc }).toStrictEqual(copy);
      }),
    );
  });
});

type Change = NodeChange | EdgeChange;
type Element = Node | Edge;
type Run<T extends Element, C extends Change> = { before: T[]; frames: C[][]; after: T[] };

/**
 * Turns any lists of changes into frames that fit: each adds only elements that are not there and
 * changes only elements that are, as the transactions of a running flow do.
 */
function fit<T extends Element, C extends Change>(
  before: T[],
  lists: C[][],
  apply: (elements: T[], changes: C[]) => T[],
): Run<T, C> {
  let after = before;
  const frames = lists.map((list) => {
    const present = new Set(after.map(({ id }) => id));
    const adds = list.filter((change) => change.type === 'add' && !present.has(change.id));
    const added = new Set(adds.map(({ id }) => id));
    const frame = list.filter((change) =>
      change.type === 'add' ? added.has(change.id) : present.has(change.id) || added.has(change.id),
    );
    after = apply(after, frame);
    return frame;
  });
  return { before, frames, after };
}

const nodeRun = fc
  .tuple(nodes, fc.array(fc.array(nodeChange, { maxLength: 5 }), { minLength: 1, maxLength: 5 }))
  .map(([before, lists]) => fit(before, lists, applyNodeChanges<Node>));
const edgeRun = fc
  .tuple(edges, fc.array(fc.array(edgeChange, { maxLength: 5 }), { minLength: 1, maxLength: 5 }))
  .map(([before, lists]) => fit(before, lists, applyEdgeChanges<Edge>));

/**
 * Whether one list of changes can say where every element ends: no element comes back after a frame
 * that removed it, and none is removed after a frame that inserted one at an index.
 */
function keepsOrder(frames: readonly (readonly Change[])[]): boolean {
  const removed = new Set<string>();
  let inserted = false;
  for (const frame of frames) {
    const adds = frame.filter((change) => change.type === 'add');
    const removals = frame.filter((change) => change.type === 'remove');
    if (adds.some(({ id }) => removed.has(id)) || (inserted && removals.length > 0)) return false;
    for (const { id } of removals) removed.add(id);
    inserted ||= adds.some((add) => add.index !== undefined);
  }
  return true;
}

type Merged = { nodes: Run<Node, NodeChange>; edges: Run<Edge, EdgeChange>; transactions: Transactions };
type Transactions = [Transaction, ...Transaction[]];

/** Both runs as one list of transactions; a run that is shorter ends with empty frames. */
const merged: fc.Arbitrary<Merged> = fc.tuple(nodeRun, edgeRun).map(([nodeSide, edgeSide]) => {
  const count = Math.max(nodeSide.frames.length, edgeSide.frames.length);
  const all = Array.from({ length: count }, (_, frame) =>
    createTransaction(
      { origin: 'user', gesture: 'g', live: frame < count - 1 },
      { nodeChanges: nodeSide.frames[frame] ?? [], edgeChanges: edgeSide.frames[frame] ?? [] },
    ),
  );
  return { nodes: nodeSide, edges: edgeSide, transactions: all as Transactions };
});

/** Every element equal; the order too, wherever a list of changes can carry it. */
function expectSame<T extends Element>(actual: T[], expected: T[], ordered: boolean): void {
  expect(byId(actual)).toStrictEqual(byId(expected));
  expect(actual).toHaveLength(expected.length);
  if (ordered) expect(actual).toStrictEqual(expected);
}

describe('transactions', () => {
  it('a merged transaction does what the transactions do one after another', async () => {
    let ordered = 0;
    await checkProperty(
      fc.property(merged, ({ nodes: n, edges: e, transactions }) => {
        const one = mergeTransactions(transactions);
        if (keepsOrder(n.frames)) ordered += 1;
        expectSame(applyNodeChanges(n.before, one.nodeChanges), n.after, keepsOrder(n.frames));
        expectSame(applyEdgeChanges(e.before, one.edgeChanges), e.after, keepsOrder(e.frames));
      }),
      RUNS,
    );
    expect(ordered).toBeGreaterThan(RUNS.numRuns / 4);
  });

  it('a coalesced transaction does what its frames do one by one, with one change per element and field', async () => {
    await checkProperty(
      fc.property(merged, ({ nodes: n, edges: e, transactions }) => {
        const one = coalesce(mergeTransactions(transactions));
        expectSame(applyNodeChanges(n.before, one.nodeChanges), n.after, keepsOrder(n.frames));
        expectSame(applyEdgeChanges(e.before, one.edgeChanges), e.after, keepsOrder(e.frames));
        for (const list of [one.nodeChanges, one.edgeChanges]) {
          const writes = list.flatMap(fieldsOf);
          expect(new Set(writes).size).toBe(writes.length);
        }
      }),
      RUNS,
    );
  });

  it('coalescing a single list of changes never changes its result, order included', async () => {
    await checkProperty(
      fc.property(nodeRun, ({ before, frames: [frame = []] }) => {
        const one = coalesce(createTransaction({ origin: 'user' }, { nodeChanges: frame }));
        expect(applyNodeChanges(before, one.nodeChanges)).toStrictEqual(applyNodeChanges(before, frame));
      }),
      RUNS,
    );
  });

  it('the inverse of merged committed transactions undoes them all', async () => {
    await checkProperty(
      fc.property(nodeRun, ({ before, frames, after }) => {
        let state = before;
        const committed = frames.map((frame): CommittedTransaction => {
          const inverse = { nodeChanges: invert(frame, state), edgeChanges: [] };
          state = applyNodeChanges(state, frame);
          return { ...createTransaction({ origin: 'user' }, { nodeChanges: frame }), inverse };
        });
        const one = mergeTransactions(committed as [CommittedTransaction, ...CommittedTransaction[]]);
        const inverses = committed.map(({ inverse }) => inverse.nodeChanges).reverse();
        const ordered = keepsOrder(inverses);
        expectSame(applyNodeChanges(after, one.inverse.nodeChanges), before, ordered);
        expectSame(applyNodeChanges(after, coalesce(one).inverse.nodeChanges), before, ordered);
        // Whoever has the state before gets an exact inverse, whatever the frames did.
        const next = applyNodeChanges(before, one.nodeChanges);
        expect(applyNodeChanges(next, invert(one.nodeChanges, before))).toStrictEqual(before);
      }),
      RUNS,
    );
  });

  it('a transaction and its inverse are plain data and survive structuredClone and JSON', async () => {
    await checkProperty(
      fc.property(nodes, nodeChanges, edges, edgeChanges, (n, nc, e, ec) => {
        const transaction: CommittedTransaction = {
          ...createTransaction(
            { origin: 'user', label: 'Edit', gesture: 'g', live: false },
            { nodeChanges: nc, edgeChanges: ec },
          ),
          inverse: { nodeChanges: invert(nc, n), edgeChanges: invert(ec, e) },
        };
        for (const value of [transaction, mergeTransactions([transaction]), coalesce(transaction)]) {
          expect(structuredClone(value)).toStrictEqual(value);
          expect(JSON.parse(JSON.stringify(value))).toStrictEqual(value);
        }
      }),
      RUNS,
    );
  });
});

/** The element fields a change writes. An add and a replace write all of them. */
function fieldsOf(change: Change): string[] {
  const of = (...fields: string[]): string[] => fields.map((field) => `${change.id} ${field}`);
  switch (change.type) {
    case 'add':
    case 'replace':
    case 'remove':
      return of('position', 'dragging', 'measured', 'resizing', 'width', 'height', 'selected', 'data', 'zIndex');
    case 'select':
      return of('selected');
    case 'data':
      return of('data');
    case 'update':
      return of(...Object.keys(change.item));
    case 'position':
      return of(...Object.keys(change).filter((key) => key === 'position' || key === 'dragging'));
    case 'dimensions': {
      const { dimensions: size, resizing, setAttributes: set } = change;
      return of(
        ...(size ? ['measured'] : []),
        ...(resizing === undefined ? [] : ['resizing']),
        ...(set === true || set === 'width' ? ['width'] : []),
        ...(set === true || set === 'height' ? ['height'] : []),
      );
    }
  }
}
