import { Component } from '@angular/core';
import { Wireloom, type Edge, type Node, type NodeChange, type TransactionMeta } from '@wireloom/core';
import type { FlowHarness } from '@wireloom/primitives/testing';
import { OnFlow, Page, open, stateOf } from './history-page.test-d';
import { WlHistory } from './public-api';

const REMOTE = { origin: 'remote' } as const;

const write = (
  flow: FlowHarness,
  meta: Partial<TransactionMeta>,
  nodeChanges: NodeChange[],
  edges: readonly Edge[] = [],
) =>
  flow.runtime.transactions.commit(
    { nodeChanges, edgeChanges: edges.map((item) => ({ id: item.id, type: 'add', item })) },
    meta,
  );

const nodeOf = (page: { nodes(): readonly Node[] }, id: string) => page.nodes().find((node) => node.id === id);

describe('undo beside another participant', () => {
  it('is not offered for what the other one did', async () => {
    const { page, flow, canUndo, undo } = await open(OnFlow);
    write(flow, REMOTE, [{ id: 'a', type: 'position', position: { x: 5, y: 5 } }]);
    expect(canUndo()).toBe(false);
    // Nor when the application has a filter of its own.
    page.filter.set(() => true);
    await flow.settle();
    write(flow, REMOTE, [{ id: 'a', type: 'position', position: { x: 6, y: 6 } }]);
    expect(await undo()).toBeUndefined();
    expect(nodeOf(page, 'a')?.position).toEqual({ x: 6, y: 6 });
  });

  it('takes back the own step and leaves what came in between, also with redo', async () => {
    const { page, flow, undo, redo } = await open(OnFlow);
    await flow.node('a').drag({ x: 40, y: 0 });
    write(
      flow,
      REMOTE,
      [
        { id: 'b', type: 'position', position: { x: 700, y: 7 } },
        { id: 'a', type: 'data', data: { color: 'red' } },
        { id: 'new', type: 'add', item: { id: 'new', position: { x: 0, y: 500 }, data: {} } },
      ],
      [{ id: 'an', source: 'a', target: 'new' }],
    );
    const theirs = () => {
      expect(nodeOf(page, 'b')?.position).toEqual({ x: 700, y: 7 });
      expect(nodeOf(page, 'a')?.data).toEqual({ label: 'A', color: 'red' });
      expect(page.nodes()).toHaveLength(6);
      expect(page.edges()).toHaveLength(3);
    };
    expect(await undo()).toBe(true);
    expect(nodeOf(page, 'a')?.position).toEqual({ x: 0, y: 0 });
    theirs();
    expect(await redo()).toBe(true);
    expect(nodeOf(page, 'a')?.position).toEqual({ x: 40, y: 0 });
    theirs();
  });

  it('leaves the fields, and the keys of the data, that the other one has written since', async () => {
    const { page, flow, undo, redo } = await open(OnFlow);
    flow.runtime.transactions.transact(() => {
      flow.runtime.nodes.updateNode('a', { position: { x: 9, y: 9 }, className: 'mine', zIndex: 3 });
      flow.runtime.nodes.updateNodeData('a', { label: 'mine', note: 'mine' });
    });
    write(flow, REMOTE, [
      { id: 'a', type: 'update', item: { className: 'theirs' } },
      { id: 'a', type: 'data', data: { note: 'theirs', color: 'red' } },
    ]);
    await undo();
    const a = nodeOf(page, 'a');
    expect(a).toMatchObject({ position: { x: 0, y: 0 }, className: 'theirs' });
    expect(a).not.toHaveProperty('zIndex');
    expect(a?.data).toEqual({ label: 'A', note: 'theirs', color: 'red' });
    await redo();
    expect(nodeOf(page, 'a')).toMatchObject({
      position: { x: 9, y: 9 },
      className: 'theirs',
      zIndex: 3,
      data: { label: 'mine', note: 'theirs', color: 'red' },
    });
  });

  it('goes on to the step before when the other one has overwritten the last one', async () => {
    const { page, flow, undo, canUndo } = await open(OnFlow);
    await flow.node('b').drag({ x: 0, y: 30 });
    await flow.node('a').drag({ x: 40, y: 0 });
    write(flow, REMOTE, [{ id: 'a', type: 'position', position: { x: 1, y: 1 } }]);
    expect(await undo()).toBe(true);
    expect(nodeOf(page, 'a')?.position).toEqual({ x: 1, y: 1 });
    expect(nodeOf(page, 'b')?.position).toEqual({ x: 600, y: 0 });
    expect(canUndo()).toBe(false);

    await flow.node('b').drag({ x: 0, y: 30 });
    write(flow, REMOTE, [{ id: 'b', type: 'remove' }]);
    expect(canUndo()).toBe(true);
    expect(await undo()).toBe(false);
    expect(canUndo()).toBe(false);
  });

  it('does not bring back an edge or a child without the node the other one has deleted', async () => {
    const { page, flow, undo, canUndo } = await open(OnFlow);
    await flow.edge('ab').delete();
    await flow.node('child').delete();
    write(flow, REMOTE, [
      { id: 'b', type: 'remove' },
      { id: 'group', type: 'remove' },
    ]);
    flow.runtime.transactions.commit({ edgeChanges: [{ id: 'ob', type: 'remove' }] }, REMOTE);
    await undo();
    await undo();
    expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'o']);
    expect(page.edges()).toEqual([]);
    expect(canUndo()).toBe(false);
  });

  it('takes away with a new node what the other one has hung on it, and redo brings it back', async () => {
    const { page, flow, undo, redo } = await open(OnFlow);
    const before = stateOf(page);
    flow.runtime.nodes.addNodes({ id: 'mine', position: { x: 0, y: 500 }, width: 300, height: 200, data: {} });
    write(
      flow,
      REMOTE,
      [
        {
          id: 'grandchild',
          type: 'add',
          item: { id: 'grandchild', parentId: 'inside', position: { x: 0, y: 0 }, data: {} },
        },
        { id: 'inside', type: 'add', item: { id: 'inside', parentId: 'mine', position: { x: 0, y: 0 }, data: {} } },
      ],
      [{ id: 'theirs', source: 'grandchild', target: 'a' }],
    );
    await flow.settle();
    const after = stateOf(page);
    expect(await undo()).toBe(true);
    expect(stateOf(page)).toEqual(before);
    await redo();
    expect(stateOf(page)).toEqual(after);
  });

  it('keeps the children and edges a step has moved into its new node', async () => {
    const { page, flow, undo, redo } = await open(OnFlow);
    const before = stateOf(page);
    flow.runtime.transactions.transact(() => {
      flow.runtime.nodes.addNodes({ id: 'box', position: { x: 0, y: 0 }, width: 900, height: 100, data: {} });
      flow.runtime.nodes.changeParent('a', 'box');
      flow.runtime.edges.updateEdge('ob', { target: 'box' });
    });
    await flow.settle();
    const after = stateOf(page);
    await undo();
    expect(stateOf(page)).toEqual(before);
    await redo();
    expect(stateOf(page)).toEqual(after);
  });
});

@Component({
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory [nodes]="nodes()" (nodesChange)="save($event)" [(edges)]="edges" />`,
})
class OneWay extends Page {
  /** A store that copies what it is given. */
  save(nodes: readonly Node[]): void {
    this.nodes.set(structuredClone(nodes) as Node[]);
  }
}

@Component({
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory [nodes]="nodes()" [(edges)]="edges" />`,
})
class OwnCopy extends Page {}

@Component({
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory [defaultNodes]="initial" [(edges)]="edges" />`,
})
class WithDefault extends Page {
  readonly initial = this.nodes();
}

@Component({
  imports: [WlHistory, Wireloom],
  template: `<wire-loom wlHistory controlled [nodes]="nodes()" [(edges)]="edges" />`,
})
class Controlled extends Page {}

describe('undo after the application has written its array', () => {
  const move = (page: Page, id: string, x: number) => {
    page.nodes.update((nodes) => nodes.map((node) => (node.id === id ? { ...node, position: { x, y: 0 } } : node)));
  };

  it.each([OnFlow, OneWay])('takes back the step and leaves what the application wrote', async (type) => {
    const { page, flow, undo, redo, canUndo } = await open(type);
    await flow.node('a').drag({ x: 40, y: 0 });
    page.nodes.update((nodes) => [
      ...nodes
        .filter(({ id }) => id !== 'o')
        .map((node) => (node.id === 'a' ? { ...node, className: 'mine', data: { ...node.data, seen: true } } : node)),
      { id: 'new', position: { x: 0, y: 500 }, data: {} },
    ]);
    page.edges.update((edges) => edges.filter(({ id }) => id !== 'ob'));
    await flow.settle();
    await undo();
    expect(flow.nodeIds()).toEqual(['a', 'b', 'group', 'child', 'new']);
    expect(page.nodes()).toEqual(flow.runtime.nodes.list());
    expect(nodeOf(page, 'a')).toMatchObject({
      position: { x: 0, y: 0 },
      className: 'mine',
      data: { label: 'A', seen: true },
    });
    // What the application writes is no step.
    expect(canUndo()).toBe(false);
    await redo();
    expect(nodeOf(page, 'a')).toMatchObject({ position: { x: 40, y: 0 }, className: 'mine' });
  });

  it.each([OnFlow, OneWay])('does not put back a field the application wrote after the step', async (type) => {
    const { page, flow, undo, canUndo } = await open(type);
    await flow.node('b').drag({ x: 0, y: 30 });
    await flow.node('a').drag({ x: 40, y: 0 });
    move(page, 'a', 7);
    await flow.settle();
    await undo();
    expect(nodeOf(page, 'a')?.position.x).toBe(7);
    expect(nodeOf(page, 'b')?.position.y).toBe(0);
    expect(canUndo()).toBe(false);
  });

  it.each([OnFlow, OneWay])('keeps what the application wrote right before the undo', async (type) => {
    const { page, flow, undo, redo } = await open(type);
    await flow.node('a').drag({ x: 40, y: 0 });
    page.nodes.update((nodes) => nodes.map((node) => (node.id === 'b' ? { ...node, className: 'mine' } : node)));
    await undo();
    expect(nodeOf(page, 'a')?.position.x).toBe(0);
    expect(nodeOf(page, 'b')?.className).toBe('mine');
    await redo();
    expect(nodeOf(page, 'a')?.position.x).toBe(40);
    expect(nodeOf(page, 'b')?.className).toBe('mine');
  });

  it('has nothing to do when a new array has replaced the copy of the flow', async () => {
    const { page, flow, undo } = await open(OwnCopy);
    await flow.node('a').drag({ x: 40, y: 0 });
    await undo();
    expect(flow.node('a').position().x).toBe(0);
    await flow.node('a').drag({ x: 40, y: 0 });
    move(page, 'b', 650);
    await flow.settle();
    expect(flow.node('a').position().x).toBe(0);
    expect(await undo()).toBe(false);
    expect(flow.node('b').position().x).toBe(650);
  });

  it('takes back what goes through the flow with defaultNodes, where there is no array to write', async () => {
    const { flow, undo, redo, canUndo } = await open(WithDefault);
    const before = flow.runtime.nodes.list();
    flow.runtime.nodes.setNodes((nodes) =>
      nodes.filter(({ id }) => id !== 'o').map((node) => ({ ...node, className: 'all' })),
    );
    await flow.settle();
    const after = flow.runtime.nodes.list();
    await undo();
    expect(flow.runtime.nodes.list()).toEqual(before);
    await redo();
    expect(flow.runtime.nodes.list()).toEqual(after);
    await undo();
    expect(canUndo()).toBe(false);
  });

  it('has no steps in a controlled flow, where the application writes everything', async () => {
    const { page, flow, canUndo } = await open(Controlled);
    await flow.node('a').drag({ x: 40, y: 0 });
    expect(nodeOf(page, 'a')?.position.x).toBe(0);
    expect(canUndo()).toBe(false);
  });
});
