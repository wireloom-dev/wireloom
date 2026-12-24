import { describe, expect, it } from 'vitest';

import type { CommittedTransaction, Node, NodeChange, TransactionMeta } from '../model/index.js';
import {
  addChange,
  applyNodeChanges,
  coalesce,
  createTransaction,
  dataChange,
  invert,
  mergeTransactions,
  orderElements,
  positionChange,
  removeChange,
  replaceChange,
  selectionChange,
  updateChange,
} from './index.js';

const node = (id: string, more: Partial<Node> = {}): Node => ({ id, position: { x: 0, y: 0 }, data: {}, ...more });
const user: TransactionMeta = { origin: 'user' };
const collapse = (nodeChanges: NodeChange[]): readonly NodeChange[] =>
  coalesce(createTransaction(user, { nodeChanges })).nodeChanges;

describe('createTransaction', () => {
  it('groups changes with their meta and copies the lists', () => {
    const meta: TransactionMeta = { origin: 'user', label: 'Move', gesture: 'drag-1', live: true };
    const nodeChanges = [positionChange('a', { x: 1, y: 1 })];
    const transaction = createTransaction(meta, { nodeChanges });
    expect(transaction).toEqual({ meta, nodeChanges, edgeChanges: [] });
    expect(transaction.nodeChanges).not.toBe(nodeChanges);
    expect(createTransaction(user, { edgeChanges: [removeChange('e')] })).toEqual({
      meta: user,
      nodeChanges: [],
      edgeChanges: [removeChange('e')],
    });
  });
});

describe('a drag of 60 frames', () => {
  const start = [node('a', { dragging: false }), node('b')];
  const frames: CommittedTransaction[] = [];
  let nodes = start;
  for (let frame = 1; frame <= 60; frame += 1) {
    const nodeChanges: NodeChange[] = [
      { ...positionChange('a', { x: frame, y: 0 }), positionAbsolute: { x: frame, y: 0 }, dragging: frame < 60 },
    ];
    const meta: TransactionMeta = { origin: 'user', label: 'Move', gesture: 'drag-1', live: frame < 60 };
    const inverse = { nodeChanges: invert(nodeChanges, nodes), edgeChanges: [] };
    frames.push({ ...createTransaction(meta, { nodeChanges }), inverse });
    nodes = applyNodeChanges(nodes, nodeChanges);
  }
  const [first, ...rest] = frames as [CommittedTransaction, ...CommittedTransaction[]];
  const step = coalesce(mergeTransactions([first, ...rest]));

  it('is one change with the last position', () => {
    expect(step.meta).toEqual({ origin: 'user', label: 'Move', gesture: 'drag-1', live: false });
    expect(step.nodeChanges).toEqual([
      {
        id: 'a',
        type: 'position',
        position: { x: 60, y: 0 },
        positionAbsolute: { x: 60, y: 0 },
        dragging: false,
      },
    ]);
  });

  it('is undone by one change with the first position', () => {
    expect(step.inverse.nodeChanges).toEqual([
      { id: 'a', type: 'position', position: { x: 0, y: 0 }, dragging: false },
    ]);
    expect(applyNodeChanges(nodes, step.inverse.nodeChanges)).toStrictEqual(start);
  });
});

describe('mergeTransactions', () => {
  const list = (...nodeChanges: NodeChange[]): ReturnType<typeof createTransaction> =>
    createTransaction(user, { nodeChanges });

  it('takes the meta of the first and is live when the last one is', () => {
    const live = createTransaction({ origin: 'user', label: 'Move', live: true }, {});
    expect(mergeTransactions([live, live]).meta).toEqual({ origin: 'user', label: 'Move', live: true });
    expect(mergeTransactions([live, list()]).meta).toEqual({ origin: 'user', label: 'Move', live: false });
  });

  it('has an inverse only when every transaction has one', () => {
    const committed: CommittedTransaction = { ...list(), inverse: { nodeChanges: [], edgeChanges: [] } };
    expect(mergeTransactions([committed, committed])).toHaveProperty('inverse');
    expect(mergeTransactions([committed, list()])).not.toHaveProperty('inverse');
  });

  it('forgets an element that was added and removed on the way', () => {
    const merged = mergeTransactions([list(addChange(node('a'))), list(removeChange('a'))]);
    expect(merged.nodeChanges).toEqual([]);
    expect(mergeTransactions([list(addChange(node('a')), removeChange('a'))]).nodeChanges).toEqual([]);
  });

  it('turns a removal and a later add into a replace in the old place', () => {
    const back = node('a', { zIndex: 2 });
    const merged = mergeTransactions([list(removeChange('a')), list(addChange(back), selectionChange('a', true))]);
    expect(merged.nodeChanges).toEqual([replaceChange(back), selectionChange('a', true)]);
  });

  it('does not correct an index for an element that a later transaction removes', () => {
    const nodes = [node('a'), node('b'), node('c')];
    const [insert, remove] = [list({ ...addChange(node('x')), index: 1 }), list(removeChange('a'))];
    const oneByOne = applyNodeChanges(applyNodeChanges(nodes, insert.nodeChanges), remove.nodeChanges);
    const merged = applyNodeChanges(nodes, mergeTransactions([insert, remove]).nodeChanges);
    expect(oneByOne.map(({ id }) => id)).toEqual(['x', 'b', 'c']);
    expect(merged.map(({ id }) => id)).toEqual(['b', 'x', 'c']);
  });

  it('keeps the first of two adds, because the second one does nothing', () => {
    const merged = mergeTransactions([list(addChange(node('a'))), list(addChange(node('a', { zIndex: 1 })))]);
    expect(merged.nodeChanges).toEqual([addChange(node('a'))]);
  });
});

describe('coalesce', () => {
  it('keeps one change per type and the last value of every field', () => {
    expect(
      collapse([
        positionChange('a', { x: 1, y: 1 }),
        selectionChange('a', true),
        { id: 'a', type: 'dimensions', dimensions: { width: 1, height: 1 }, resizing: true, setAttributes: true },
        { id: 'a', type: 'position', dragging: false },
        selectionChange('a', false),
        { id: 'a', type: 'dimensions', dimensions: { width: 2, height: 2 }, resizing: false, setAttributes: true },
        dataChange('a', { n: 1 }),
        dataChange('a', { m: 2 }),
      ]),
    ).toEqual([
      selectionChange('a', false),
      { id: 'a', type: 'position', position: { x: 1, y: 1 }, dragging: false },
      { id: 'a', type: 'dimensions', dimensions: { width: 2, height: 2 }, resizing: false, setAttributes: true },
      dataChange('a', { n: 1, m: 2 }),
    ]);
  });

  it('writes a field once when changes of two types write it', () => {
    expect(
      collapse([
        positionChange('a', { x: 1, y: 1 }),
        updateChange<Node>('a', { position: { x: 2, y: 2 }, data: { n: 1 } }),
        dataChange('a', { m: 2 }),
      ]),
    ).toEqual([updateChange<Node>('a', { position: { x: 2, y: 2 } }), dataChange('a', { n: 1, m: 2 }, true)]);
  });

  it('keeps a width that is no longer the measured one', () => {
    const resized = { id: 'a', type: 'dimensions', dimensions: { width: 1, height: 1 }, setAttributes: true } as const;
    const measured = { id: 'a', type: 'dimensions', dimensions: { width: 1, height: 5 } } as const;
    expect(collapse([resized, measured])).toEqual([
      { ...measured, setAttributes: 'width' },
      updateChange<Node>('a', { height: 1 }),
    ]);
  });

  it('puts later changes into an added or a replaced element, and keeps only a removal', () => {
    const move = positionChange('a', { x: 1, y: 1 });
    const moved = node('a', { position: { x: 1, y: 1 } });
    expect(collapse([{ ...addChange(node('a')), index: 2 }, move])).toEqual([{ ...addChange(moved), index: 2 }]);
    expect(collapse([selectionChange('a', true), replaceChange(node('a')), move])).toEqual([replaceChange(moved)]);
    expect(collapse([move, removeChange('a')])).toEqual([removeChange('a')]);
    expect(collapse([addChange(node('a')), removeChange('a')])).toEqual([removeChange('a')]);
  });

  it('leaves a transaction that is not committed without an inverse', () => {
    expect(coalesce(createTransaction(user, {}))).toEqual({ meta: user, nodeChanges: [], edgeChanges: [] });
  });
});

describe('the order of a transaction', () => {
  const nodes = [node('a'), node('b'), node('c')];
  const order = (after: string[], before: string[]): CommittedTransaction => ({
    ...createTransaction(user, { nodeOrder: after, edgeOrder: ['e'] }),
    inverse: { nodeChanges: [], edgeChanges: [], nodeOrder: before },
  });

  it('puts the named elements first and keeps the others behind them', () => {
    expect(orderElements(nodes, ['c', 'missing', 'a']).map(({ id }) => id)).toEqual(['c', 'a', 'b']);
  });

  it('survives merging and coalescing, the last one wins', () => {
    const merged = coalesce(mergeTransactions([order(['b', 'a'], ['a', 'b']), order(['c', 'b'], ['b', 'a'])]));
    expect(merged).toMatchObject({ nodeOrder: ['c', 'b'], edgeOrder: ['e'], inverse: { nodeOrder: ['a', 'b'] } });
    expect('edgeOrder' in merged.inverse).toBe(false);
  });
});
