import type { Injector } from '@angular/core';
import { FlowClock, EdgesState, NodesState } from '../contracts';
import { chainEdges, nestedNodes, testNode } from './graphs';

/*
 * What every implementation of a contract has to do. The fakes run these suites, and so does the
 * default implementation of the work package that builds it, so the two cannot drift apart.
 */

/** @param create - an injector whose `NodesState` is the one under test, without nodes */
export function describeNodesState(name: string, create: () => Injector): void {
  describe(`${name} is a NodesState`, () => {
    const setup = (): NodesState => {
      const nodes = create().get(NodesState);
      nodes.setNodes(nestedNodes());
      return nodes;
    };

    it('keeps the order of the list and knows the children', () => {
      const nodes = setup();
      expect(nodes.ids()).toEqual(['group', 'a', 'a1', 'b', 'free']);
      expect(nodes.children('group')).toEqual(['a', 'b']);
      expect(nodes.children('free')).toEqual([]);
    });

    it('answers unknown ids with nothing', () => {
      const nodes = setup();
      expect(nodes.node('x')).toBeUndefined();
      expect(nodes.geometry('x')).toBeUndefined();
      expect(nodes.internalNode('x')).toBeUndefined();
      expect(nodes.handles('x')).toBeUndefined();
      expect(nodes.measured('x')).toBeUndefined();
    });

    it('places a child relative to its parents', () => {
      const nodes = setup();
      expect(nodes.geometry('a1')?.positionAbsolute).toEqual({ x: 130, y: 130 });
      nodes.updateNode('group', { position: { x: 0, y: 0 } });
      expect(nodes.geometry('a1')?.positionAbsolute).toEqual({ x: 30, y: 30 });
      expect(nodes.internalNode('a1')?.internals.positionAbsolute).toEqual({ x: 30, y: 30 });
      expect(nodes.lookup().get('a1')?.internals.positionAbsolute).toEqual({ x: 30, y: 30 });
    });

    it('applies changes and an order', () => {
      const nodes = setup();
      nodes.apply([{ type: 'select', id: 'b', selected: true }], ['free', 'group']);
      expect(nodes.selectedIds()).toEqual(['b']);
      expect(nodes.ids()).toEqual(['free', 'group', 'a', 'a1', 'b']);
    });

    it('takes a draft back with the very same objects', () => {
      const nodes = setup();
      const ids = nodes.ids();
      const before = nodes.list();
      const end = nodes.draft();
      nodes.apply([{ type: 'select', id: 'b', selected: true }], ['free', 'group']);
      nodes.apply([{ type: 'remove', id: 'a1' }]);
      expect(nodes.selectedIds()).toEqual(['b']);
      expect(nodes.node('a1')).toBeUndefined();
      end();
      expect(nodes.ids()).toEqual(ids);
      nodes.list().forEach((node, index) => {
        expect(node).toBe(before[index]);
      });
    });

    it('adds nodes, merges updates and counts geometry', () => {
      const nodes = setup();
      const epoch = nodes.geometryEpoch();
      nodes.addNodes(testNode('new', 0, 0, { hidden: true }));
      nodes.updateNodeData('new', { done: true });
      expect(nodes.hiddenIds()).toEqual(['new']);
      expect(nodes.node('new')?.data).toEqual({ label: 'new', done: true });
      expect(nodes.geometryEpoch()).toBeGreaterThan(epoch);
      expect(nodes.takeChangedIds()).toContain('new');
      expect(nodes.takeChangedIds()).toEqual([]);
    });

    it('prefers what was measured to what was declared', () => {
      const nodes = setup();
      nodes.setNodes([{ id: 'a', position: { x: 0, y: 0 }, data: {} }]);
      expect(nodes.nodesInitialized()).toBe(false);
      nodes.setMeasurements([{ id: 'a', dimensions: { width: 70, height: 30 }, handles: { source: [], target: [] } }]);
      expect(nodes.nodesInitialized()).toBe(true);
      expect(nodes.measured('a')).toEqual({ width: 70, height: 30 });
      expect(nodes.handles('a')).toEqual({ source: [], target: [] });
      expect(nodes.getNodesBounds(['a'])).toEqual({ x: 0, y: 0, width: 70, height: 30 });
    });
  });
}

/** @param create - an injector whose `EdgesState` is the one under test, without edges */
export function describeEdgesState(name: string, create: () => Injector): void {
  describe(`${name} is an EdgesState`, () => {
    const setup = (): { nodes: NodesState; edges: EdgesState } => {
      const injector = create();
      const nodes = injector.get(NodesState);
      const edges = injector.get(EdgesState);
      const list = [testNode('n0', 0, 0), testNode('n1', 0, 100), testNode('n2', 0, 200)];
      nodes.setNodes(list);
      edges.setEdges(chainEdges(list));
      return { nodes, edges };
    };

    it('ends an edge at the handles of its nodes', () => {
      const { nodes, edges } = setup();
      expect(edges.endpoints('e0')).toMatchObject({ sourceX: 50, sourceY: 40, targetX: 50, targetY: 100 });
      nodes.updateNode('n1', { position: { x: 10, y: 100 } });
      expect(edges.endpoints('e0')).toMatchObject({ sourceX: 50, targetX: 60 });
      expect(edges.endpoints('x')).toBeUndefined();
      edges.updateEdge('e0', { target: 'gone' });
      expect(edges.endpoints('e0')).toBeUndefined();
    });

    it('knows the connections of a node and of a handle', () => {
      const { edges } = setup();
      const ids = (query: Parameters<EdgesState['connections']>[0]) =>
        edges.connections(query).map((connection) => connection.edgeId);
      expect(ids({ nodeId: 'n1' })).toEqual(['e0', 'e1']);
      expect(ids({ nodeId: 'n1', type: 'source' })).toEqual(['e1']);
      expect(ids({ nodeId: 'n1', type: 'source', handleId: 'other' })).toEqual([]);
    });

    it('takes a draft back with the very same objects', () => {
      const { edges } = setup();
      const before = edges.list();
      const end = edges.draft();
      edges.apply([{ type: 'select', id: 'e1', selected: true }], ['e1', 'e0']);
      expect(edges.selectedIds()).toEqual(['e1']);
      end();
      expect(edges.list()).toHaveLength(before.length);
      edges.list().forEach((edge, index) => {
        expect(edge).toBe(before[index]);
      });
    });

    it('applies changes, adds and merges updates', () => {
      const { edges } = setup();
      edges.apply([{ type: 'select', id: 'e1', selected: true }], ['e1', 'e0']);
      expect(edges.ids()).toEqual(['e1', 'e0']);
      expect(edges.selectedIds()).toEqual(['e1']);
      edges.addEdges({ id: 'new', source: 'n0', target: 'n2', zIndex: 7 });
      edges.updateEdgeData('new', { weight: 2 });
      expect(edges.edge('new')?.data).toEqual({ weight: 2 });
      expect(edges.zIndex('new')).toBe(7);
      expect(edges.list()).toHaveLength(3);
      expect(edges.takeChangedIds()).toContain('new');
    });
  });
}

/** @param create - a clock and a function that lets time pass on it */
export function describeFlowClock(
  name: string,
  create: () => { readonly clock: FlowClock; readonly advance: (milliseconds: number) => void },
): void {
  describe(`${name} is a FlowClock`, () => {
    it('runs a frame once, with one time for all of its callbacks', () => {
      const { clock, advance } = create();
      const times: number[] = [];
      clock.frame((time) => times.push(time));
      clock.frame((time) => times.push(time));
      advance(16);
      expect(times).toHaveLength(2);
      expect(times[0]).toBe(times[1]);
      advance(100);
      expect(times).toHaveLength(2);
    });

    it('joins requests with the same key', () => {
      const { clock, advance } = create();
      const calls: string[] = [];
      clock.frame(() => calls.push('first'), 'key');
      clock.frame(() => calls.push('other'));
      clock.frame(() => calls.push('last'), 'key');
      advance(16);
      expect(calls).toEqual(['last', 'other']);
    });

    it('runs a timeout when it is due and takes a request back', () => {
      const { clock, advance } = create();
      const calls: string[] = [];
      clock.timeout(() => calls.push('late'), 50);
      clock.timeout(() => calls.push('never'), 20)();
      advance(49);
      expect(calls).toEqual([]);
      advance(1);
      expect(calls).toEqual(['late']);
      expect(clock.now()).toBe(50);
    });
  });
}
