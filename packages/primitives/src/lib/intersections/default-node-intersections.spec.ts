import { signal } from '@angular/core';
import {
  GridIndex,
  LinearIndex,
  toInternalNode,
  type Node,
  type NodeOrigin,
  type SpatialIndex,
} from '@wireloom/kernel';
import { FlowOptions, NodeIntersections, NodesState } from '../contracts';
import { createFlowInjector, gridNodes } from '../testing-internal';
import { SPATIAL_INDEX_FACTORY } from '../tokens';
import type { SpatialIndexFactory } from '../types';

const node = (id: string, x: number, y: number, size: number, fields: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  width: size,
  height: size,
  data: {},
  ...fields,
});

function setup(nodes: readonly Node[], nodeOrigin: NodeOrigin = [0, 0], factory?: SpatialIndexFactory) {
  const injector = createFlowInjector(...(factory ? [{ provide: SPATIAL_INDEX_FACTORY, useValue: factory }] : []));
  injector.get(FlowOptions).connect({ nodeOrigin: signal(nodeOrigin) });
  const state = injector.get(NodesState);
  const array = signal(nodes);
  state
    .connectArray({
      value: array,
      initial: signal(undefined),
      write: (next) => {
        array.set(next);
      },
    })
    .sync();
  return { state, array, flow: injector.get(NodeIntersections) };
}
const ids = (nodes: readonly Node[]) => nodes.map(({ id }) => id);

const row = [node('a', 0, 0, 100), node('b', 50, 50, 100), node('inside', 60, 60, 10), node('far', 500, 500, 100)];

describe.each<[string, SpatialIndexFactory]>([
  ['grid', () => new GridIndex()],
  ['linear', () => new LinearIndex()],
])('intersections with the %s index (US-160-05)', (_, factory) => {
  it('finds the nodes a node or a rectangle overlaps, partly or completely', () => {
    const { flow, state } = setup(row, [0, 0], factory);
    expect(ids(flow.getIntersectingNodes({ id: 'a' }))).toEqual(['b', 'inside']);
    // One has to contain the other.
    expect(ids(flow.getIntersectingNodes({ id: 'a' }, false))).toEqual(['inside']);
    expect(ids(flow.getIntersectingNodes({ id: 'inside' }, false))).toEqual(['a', 'b']);
    const area = { x: 90, y: 90, width: 20, height: 20 };
    expect(ids(flow.getIntersectingNodes(area))).toEqual(['a', 'b']);
    expect(ids(flow.getIntersectingNodes(area, false))).toEqual(['b']);
    // The nodes of the application, not internal ones.
    expect(flow.getIntersectingNodes(area)[0]).toBe(state.node('a'));
    expect(flow.isNodeIntersecting({ id: 'a' }, area)).toBe(true);
    expect(flow.isNodeIntersecting({ id: 'a' }, area, false)).toBe(false);
    expect(flow.isNodeIntersecting(area, { ...area, x: 105 })).toBe(true);
    expect(flow.isNodeIntersecting({ id: 'far' }, area)).toBe(false);
  });

  it('asks only for the nodes it is given', () => {
    const { flow } = setup(row, [0, 0], factory);
    const [a, b, , far] = row;
    if (!a || !b || !far) throw new Error('Nodes are missing.');
    expect(flow.getIntersectingNodes(a, true, [far, b, a])).toEqual([b]);
    expect(flow.getIntersectingNodes({ x: 0, y: 0, width: 5, height: 5 }, true, [far, b, a])).toEqual([a]);
  });

  // The page and the results of upstream's intersection-origin.spec.ts.
  it('honours a node origin, of the flow and of a node', () => {
    const { flow, state } = setup(
      [
        node('root', 100, 100, 100),
        node('own-origin', 300, 300, 100, { origin: [0, 0] }),
        node('parent', 500, 500, 200),
        node('child', 50, 50, 50, { parentId: 'parent' }),
      ],
      [0.5, 0.5],
      factory,
    );
    const nodeOf = (id: string): Node => {
      const found = state.node(id);
      if (!found) throw new Error(`There is no node ${id}.`);
      return found;
    };
    const area = { x: 55, y: 55, width: 5, height: 5 };
    expect(flow.isNodeIntersecting(nodeOf('root'), area)).toBe(true);
    expect(flow.isNodeIntersecting({ id: 'root' }, area)).toBe(true);
    expect(ids(flow.getIntersectingNodes(area, true, [nodeOf('root')]))).toEqual(['root']);
    expect(ids(flow.getIntersectingNodes(area))).toEqual(['root']);
    expect(flow.isNodeIntersecting(nodeOf('own-origin'), { x: 295, y: 295, width: 2, height: 2 })).toBe(false);
    expect(flow.isNodeIntersecting(nodeOf('child'), { x: 426, y: 426, width: 5, height: 5 })).toBe(true);
    expect(ids(flow.getIntersectingNodes(nodeOf('child')))).toEqual(['parent']);
  });
});

it('takes a node object where it says it is, before the flow has it there', () => {
  const { flow, state } = setup(
    [node('parent', 500, 500, 200), node('child', 50, 50, 50, { parentId: 'parent' }), node('far', 900, 900, 50)],
    [0.5, 0.5],
  );
  const child = state.node('child');
  const internal = state.internalNode('child');
  if (!child || !internal) throw new Error('The child is missing.');
  const moved = { ...child, position: { x: 490, y: 490 } };
  expect(ids(flow.getIntersectingNodes(moved))).toEqual(['far']);
  expect(ids(flow.getIntersectingNodes({ ...moved, parentId: undefined } as unknown as Node))).toEqual(['parent']);
  // The same with the internal node of an event, and with a node the flow does not have.
  const geometry = state.geometry('child');
  if (!geometry) throw new Error('The child has no place.');
  expect(ids(flow.getIntersectingNodes(toInternalNode(moved, geometry)))).toEqual(['far']);
  expect(ids(flow.getIntersectingNodes(node('ghost', 880, 880, 10)))).toEqual(['far']);
  // Without a size of its own it has the measured one.
  state.setMeasurements([{ id: 'far', dimensions: { width: 400, height: 400 } }]);
  const bare: Node = { id: 'far', position: { x: 650, y: 650 }, data: {} };
  expect(ids(flow.getIntersectingNodes(bare))).toEqual(['parent', 'child']);
});

it('leaves out what is not there or has no size, and follows the nodes', () => {
  const { flow, array } = setup([...row, { id: 'unmeasured', position: { x: 10, y: 10 }, data: {} }]);
  expect(flow.getIntersectingNodes({ id: 'nobody' })).toEqual([]);
  expect(flow.isNodeIntersecting({ id: 'nobody' }, { x: 0, y: 0, width: 1, height: 1 })).toBe(false);
  expect(flow.getIntersectingNodes({ id: 'unmeasured' })).toEqual([]);
  expect(ids(flow.getIntersectingNodes({ id: 'a' }))).toEqual(['b', 'inside']);
  // Written by the application and not delivered yet.
  array.update((nodes) => nodes.map((n) => (n.id === 'far' ? { ...n, position: { x: 90, y: 0 } } : n)));
  expect(ids(flow.getIntersectingNodes({ id: 'a' }))).toEqual(['b', 'inside', 'far']);
});

it('does not look at nodes that are far away', () => {
  const read = new Set<string>();
  const factory = <Value>(): SpatialIndex<Value> => {
    const index = new GridIndex<Value>();
    const search = index.search.bind(index);
    return Object.assign(index, {
      search: (...args: Parameters<typeof search>) => {
        const found = search(...args);
        for (const { id } of found) read.add(id);
        return found;
      },
      entries: () => {
        throw new Error('It has scanned all nodes.');
      },
    });
  };
  const { flow } = setup(gridNodes(1000), [0, 0], factory);
  expect(flow.getIntersectingNodes({ id: 'n0' })).toEqual([]);
  expect(ids(flow.getIntersectingNodes({ x: 0, y: 0, width: 160, height: 20 }))).toEqual(['n0', 'n1']);
  expect(read.size).toBeLessThan(10);
});
