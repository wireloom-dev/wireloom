import { describe, expect, it } from 'vitest';

import { Position, type HandleBounds, type InternalNode, type NodeBase, type Rect } from '../model/index.js';
import * as spatial from './index.js';

type TestNode = InternalNode<NodeBase>;

const handle = (nodeId: string, type: 'source' | 'target', x: number, y: number, id?: string | null): HandleBounds => ({
  nodeId,
  type,
  x,
  y,
  width: 10,
  height: 10,
  position: Position.Left,
  ...(id === undefined ? {} : { id }),
});

function node(id: string, rect: Rect, fields: Partial<NodeBase> = {}, handles: HandleBounds[] | null = []): TestNode {
  const { x, y, width, height } = rect;
  const user: NodeBase = { id, position: { x, y }, data: {}, ...fields };
  return {
    ...user,
    measured: { width, height },
    internals: {
      positionAbsolute: { x, y },
      z: 0,
      userNode: user,
      isParent: false,
      ...(handles && {
        handleBounds: {
          source: handles.filter(({ type }) => type === 'source'),
          target: handles.filter(({ type }) => type === 'target'),
        },
      }),
    },
  };
}
const area = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
const idsOf = (nodes: readonly TestNode[]): string[] => nodes.map(({ id }) => id);

describe.each([
  ['LinearIndex', () => new spatial.LinearIndex<TestNode>()],
  ['GridIndex', () => new spatial.GridIndex<TestNode>()],
])('queries on a %s', (_, create: () => spatial.SpatialIndex<TestNode>) => {
  const indexOf = (...nodes: TestNode[]): spatial.SpatialIndex<TestNode> => {
    const index = create();
    index.load(nodes.map(spatial.getNodeEntry));
    return index;
  };

  describe('getNodesInViewport', () => {
    const pane = area(0, 0, 100, 100);

    it('returns a node as soon as a part of it is in the pane, or only when all of it is', () => {
      const index = indexOf(node('in', area(0, 0, 50, 50)), node('across', area(80, 0, 50, 50)));
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 1]))).toEqual(['in', 'across']);
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 1], false))).toEqual(['in']);
    });

    it('applies the transform of the viewport', () => {
      const index = indexOf(node('a', area(0, 0, 50, 50)), node('b', area(300, 0, 50, 50)));
      expect(idsOf(spatial.getNodesInViewport(index, pane, [-600, 0, 2]))).toEqual(['b']);
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 0.25]))).toEqual(['a', 'b']);
    });

    it('never returns a hidden node and always returns one that is unmeasured or dragged', () => {
      const far = area(5000, 5000, 50, 50);
      const index = indexOf(
        node('far', far),
        node('hidden', area(0, 0, 50, 50), { hidden: true }),
        node('hidden and dragged', far, { hidden: true, dragging: true }),
        node('without handle bounds', far, {}, null),
        node('without dimensions', area(5000, 5000, 0, 0)),
        node('dragged', far, { dragging: true }),
      );
      const expected = ['without handle bounds', 'without dimensions', 'dragged'];
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 1], true))).toEqual(expected);
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 1], false))).toEqual(expected);
    });

    it('leaves out nodes that cannot be selected on request', () => {
      const index = indexOf(
        node('no', area(0, 0, 10, 10), { selectable: false }),
        node('yes', area(0, 0, 10, 10), { selectable: true }),
        node('default', area(0, 0, 10, 10)),
      );
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 1], true))).toEqual(['no', 'yes', 'default']);
      expect(idsOf(spatial.getNodesInViewport(index, pane, [0, 0, 1], true, true))).toEqual(['yes', 'default']);
    });
  });

  describe('intersections', () => {
    const index = indexOf(
      node('a', area(0, 0, 100, 100)),
      node('across', area(90, 0, 100, 100)),
      node('inside', area(10, 10, 20, 20)),
      node('beside', area(-50, 0, 50, 50)),
      node('dragged', area(900, 0, 10, 10), { dragging: true }),
      node('hidden', area(50, 50, 10, 10), { hidden: true }),
    );

    it('finds the nodes that overlap a node, without the node itself', () => {
      expect(idsOf(spatial.getIntersectingNodes(index, { id: 'a' }))).toEqual(['across', 'inside', 'hidden']);
      expect(idsOf(spatial.getIntersectingNodes(index, { id: 'a' }, false))).toEqual(['inside', 'hidden']);
      expect(idsOf(spatial.getIntersectingNodes(index, { id: 'inside' }, false))).toEqual(['a']);
    });

    it('finds the nodes that overlap a rectangle', () => {
      expect(idsOf(spatial.getIntersectingNodes(index, area(95, 95, 10, 10)))).toEqual(['a', 'across']);
      expect(idsOf(spatial.getIntersectingNodes(index, area(95, 95, 10, 10), false))).toEqual([]);
    });

    it('returns every node for a rectangle without an area, as upstream', () => {
      expect(spatial.getIntersectingNodes(index, area(400, 400, 0, 10)).length).toBe(6);
    });

    it('finds nothing for a node that is not there and for something that is no rectangle', () => {
      for (const target of [{ id: 'missing' }, area(NaN, 0, 10, 10)]) {
        expect(spatial.getIntersectingNodes(index, target)).toEqual([]);
        expect(spatial.isNodeIntersecting(index, target, area(0, 0, 10, 10))).toBe(false);
      }
    });

    it('says whether a node or a rectangle overlaps an area', () => {
      expect(spatial.isNodeIntersecting(index, { id: 'a' }, area(90, 90, 50, 50))).toBe(true);
      expect(spatial.isNodeIntersecting(index, { id: 'a' }, area(90, 90, 50, 50), false)).toBe(false);
      expect(spatial.isNodeIntersecting(index, { id: 'a' }, area(10, 10, 50, 50), false)).toBe(true);
      expect(spatial.isNodeIntersecting(index, area(0, 0, 10, 10), area(10, 0, 10, 10))).toBe(false);
    });
  });

  describe('getClosestHandle', () => {
    const rect = area(0, 0, 100, 100);
    const from = { nodeId: 'start', type: 'source', id: null } as const;

    it('returns the nearest handle within the radius, with its centre in the flow', () => {
      const index = indexOf(
        node('a', rect, {}, [handle('a', 'target', -5, 45, null)]),
        node('b', area(200, 0, 100, 100), {}, [handle('b', 'target', -5, 45, null)]),
      );
      expect(spatial.getClosestHandle(index, { x: 190, y: 50 }, 20, from)).toMatchObject({
        nodeId: 'b',
        x: 200,
        y: 50,
      });
      expect(spatial.getClosestHandle(index, { x: 100, y: 50 }, 20, from)).toBeNull();
    });

    it('prefers the opposite type among equally close handles, then the first', () => {
      const handles = [handle('a', 'source', 0, 0, 's1'), handle('a', 'source', 0, 0, 's2')];
      const point = { x: 5, y: 5 };
      const sources = indexOf(node('a', rect, {}, handles));
      expect(spatial.getClosestHandle(sources, point, 20, from)?.id).toBe('s1');
      const both = indexOf(node('a', rect, {}, [...handles, handle('a', 'target', 0, 0, 't1')]));
      expect(spatial.getClosestHandle(both, point, 20, from)?.id).toBe('t1');
      expect(spatial.getClosestHandle(both, point, 20, { ...from, type: 'target' })?.id).toBe('s1');
    });

    it('never returns the start handle, whether a missing id is null or undefined', () => {
      for (const id of [null, undefined]) {
        const index = indexOf(node('start', rect, {}, [handle('start', 'source', 0, 0, id)]));
        expect(spatial.getClosestHandle(index, { x: 5, y: 5 }, 20, from)).toBeNull();
        expect(spatial.getClosestHandle(index, { x: 5, y: 5 }, 20, { nodeId: 'start', type: 'source' })).toBeNull();
        expect(spatial.getClosestHandle(index, { x: 5, y: 5 }, 20, { ...from, type: 'target' })).not.toBeNull();
      }
    });

    it('searches nodes within the radius plus 250, and no node without an area', () => {
      const farHandle = (id: string, distance: number): HandleBounds => handle(id, 'target', -distance - 5, -5, null);
      const at = (distance: number, size = 100): TestNode =>
        node('a', area(distance, 0, size, size), {}, [farHandle('a', distance)]);
      expect(spatial.getClosestHandle(indexOf(at(269)), { x: 0, y: 0 }, 20, from)).not.toBeNull();
      expect(spatial.getClosestHandle(indexOf(at(270)), { x: 0, y: 0 }, 20, from)).toBeNull();
      expect(spatial.getClosestHandle(indexOf(at(0, 0)), { x: 0, y: 0 }, 20, from)).toBeNull();
    });

    it('skips a node whose handles are unknown', () => {
      expect(spatial.getClosestHandle(indexOf(node('a', rect, {}, null)), { x: 0, y: 0 }, 20, from)).toBeNull();
    });
  });

  describe('getEdgesInRect', () => {
    it('finds edges by their bounding box, straight lines included', () => {
      const edges = _ === 'GridIndex' ? new spatial.GridIndex<string>() : new spatial.LinearIndex<string>();
      edges.load([
        { id: 'box', rect: area(0, 0, 100, 100), value: '' },
        { id: 'far', rect: area(500, 0, 100, 100), value: '' },
        { id: 'horizontal', rect: area(-100, 50, 400, 0), value: '' },
        { id: 'far horizontal', rect: area(-100, 500, 400, 0), value: '' },
        { id: 'vertical', rect: area(50, -100, 0, 400), value: '' },
        { id: 'pinned', rect: area(900, 0, 10, 10), value: '', always: true },
      ]);
      expect(spatial.getEdgesInRect(edges, area(40, 40, 20, 20))).toEqual(['box', 'horizontal', 'vertical', 'pinned']);
    });
  });
});
