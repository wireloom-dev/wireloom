import { applyNodeChanges, orderElements, updateChange, type Node, type NodeChange } from '@wireloom/kernel';
import * as fc from 'fast-check';
import { listChanges } from './list-changes';

const nodeOf = (id: string, x: number): Node => ({ id, position: { x, y: 0 }, data: {} });
const lists = fc.uniqueArray(fc.tuple(fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f'), fc.nat(2)), {
  selector: ([id]) => id,
});
const nodesOf = (list: readonly (readonly [string, number])[]): Node[] => list.map(([id, x]) => nodeOf(id, x));
const changeOf = (before: Node, after: Node): NodeChange | undefined =>
  before.position.x === after.position.x ? undefined : updateChange<Node>(before.id, { position: after.position });

describe('listChanges', () => {
  it('its changes and its order turn the one list into the other', async () => {
    await fc.assert(
      fc.property(lists, lists, (from, to) => {
        const before = nodesOf(from);
        const after = nodesOf(to);
        const { changes, order } = listChanges(before, after, changeOf);
        const applied = applyNodeChanges(before, changes);
        expect(order ? orderElements(applied, order) : applied).toEqual(after);
      }),
      { seed: 0x1f10 },
    );
  });

  it('has an order only when elements that stay have changed places', async () => {
    await fc.assert(
      fc.property(lists, lists, (from, to) => {
        const before = nodesOf(from);
        const after = nodesOf(to);
        const staying = (list: readonly Node[], other: readonly Node[]): string[] =>
          list.flatMap(({ id }) => (other.some((node) => node.id === id) ? [id] : []));
        const isMoved = staying(before, after).join() !== staying(after, before).join();
        expect(listChanges(before, after, changeOf).order !== undefined).toBe(isMoved);
      }),
      { seed: 0x1f10 },
    );
  });

  it('takes the last of two with one id, in the place of the first, and tells who asks', () => {
    const heard: string[] = [];
    const after = [nodeOf('a', 1), nodeOf('b', 0), nodeOf('a', 2)];
    const { changes } = listChanges<Node, NodeChange>([], after, changeOf, (id) => heard.push(id));
    expect(applyNodeChanges([], changes)).toEqual([nodeOf('a', 2), nodeOf('b', 0)]);
    expect(heard).toEqual(['a']);
    expect(listChanges<Node, NodeChange>([], after, changeOf).changes).toHaveLength(2);
  });
});
