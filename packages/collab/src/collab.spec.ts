import { Doc, Map as YMap, applyUpdate } from 'yjs';
import {
  Controlled,
  OnFlow,
  OnProvider,
  WithDefault,
  connect,
  inDoc,
  noClients,
  open,
  startEdges,
  startNodes,
  type Client,
} from './collab-page.test-d';

afterEach(noClients);

const position = ({ flow }: Client, id: string) => flow.node(id).position();

/** Two clients with documents that are connected. */
async function two() {
  const ada = await open(OnFlow);
  const ben = await open(OnFlow);
  const disconnect = connect(ada.doc, ben.doc);
  await ben.flow.settle();
  ada.steps.length = 0;
  ben.steps.length = 0;
  return { ada, ben, disconnect };
}

describe('the start', () => {
  it('fills an empty document with the flow', async () => {
    const { map, diagram, steps } = await open(OnFlow);
    expect(map.get('format')).toBe(1);
    expect(inDoc(map, 'n:child')).toEqual({
      parentId: 'group',
      extent: 'parent',
      position: { x: 20, y: 60 },
      $order: 3,
    });
    expect(inDoc(map, 'e:ab')).toEqual({ source: 'a', target: 'b', 'data.weight': 1, $order: 0 });
    expect(diagram()).toEqual({ nodes: startNodes(), edges: startEdges() });
    // Filling it is nothing the flow has to be told.
    expect(steps.filter(({ meta }) => meta.origin === 'remote')).toEqual([]);
  });

  it('shows a document that is in use, in one transaction', async () => {
    const { doc } = await open(OnFlow, ({ nodes, edges }) => {
      nodes.set([{ id: 'x', type: 'input', position: { x: 5, y: 5 }, data: { label: 'X' } }]);
      edges.set([]);
    });
    const { diagram, page, steps } = await open(OnFlow, (target) => {
      target.doc.set(doc);
    });
    expect(diagram()).toEqual({
      nodes: [{ id: 'x', type: 'input', position: { x: 5, y: 5 }, data: { label: 'X' } }],
      edges: [],
    });
    expect(page.nodes().map(({ id }) => id)).toEqual(['x']);
    expect(steps.filter(({ meta }) => meta.origin === 'remote')).toHaveLength(1);
  });

  it('empties the flow with an empty document when it shall not be filled', async () => {
    const { map, flow } = await open(OnFlow, ({ seed }) => {
      seed.set(false);
    });
    expect(flow.nodeIds()).toEqual([]);
    expect(flow.edgeIds()).toEqual([]);
    expect(map.size).toBe(0);
  });

  it('has everything once when two clients begin at the same time, and loses no edit from before they met', async () => {
    const ada = await open(OnFlow);
    const ben = await open(OnFlow);
    await ada.flow.node('a').drag({ x: 50, y: 0 });
    ben.flow.runtime.nodes.updateNodeData('a', { label: 'Ben' });
    await ben.flow.edge('ab').delete();
    connect(ada.doc, ben.doc);
    await ada.flow.settle();
    for (const client of [ada, ben]) {
      expect(client.flow.nodeIds()).toEqual(['a', 'b', 'group', 'child']);
      expect(client.flow.edgeIds()).toEqual([]);
      expect(position(client, 'a')).toEqual({ x: 50, y: 0 });
      expect(client.flow.runtime.nodes.node('a')?.data).toEqual({ label: 'Ben' });
    }
  });

  it('does not fill a document again that others have emptied', async () => {
    const ada = await open(OnFlow);
    ada.flow.runtime.transactions.transact(() => {
      ada.flow.runtime.nodes.setNodes([]);
      ada.flow.runtime.edges.setEdges([]);
    });
    const ben = await open(OnFlow, ({ doc }) => {
      doc.set(ada.doc);
    });
    expect(ben.flow.nodeIds()).toEqual([]);
  });

  it('waits for a document, follows another one, and leaves the first alone from then on', async () => {
    const { page, flow, diagram } = await open(OnFlow, ({ doc }) => {
      doc.set(undefined);
    });
    await flow.node('a').drag({ x: 50, y: 0 });
    const first = new Doc();
    page.doc.set(first);
    await flow.settle();
    expect(inDoc(first.getMap('wireloom'), 'n:a')).toMatchObject({ position: { x: 50, y: 0 } });

    const other = await open(OnFlow, ({ nodes, edges }) => {
      nodes.set([{ id: 'x', position: { x: 5, y: 5 }, data: {} }]);
      edges.set([]);
    });
    page.doc.set(other.doc);
    await flow.settle();
    expect(diagram()).toEqual(other.diagram());
    await flow.node('x').drag({ x: 10, y: 0 });
    expect(position(other, 'x')).toEqual({ x: 15, y: 5 });
    expect([...first.getMap('wireloom').keys()]).toEqual(['format', 'n:a', 'n:b', 'n:group', 'n:child', 'e:ab']);
  });

  it('takes a map of a document, beside other things in it', async () => {
    const doc = new Doc();
    const boards = doc.getMap<YMap<unknown>>('boards');
    boards.set('one', new YMap());
    boards.set('two', new YMap());
    const one = await open(OnFlow, (page) => {
      page.doc.set(boards.get('one'));
    });
    const other = await open(OnFlow, (page) => {
      page.doc.set(boards.get('two'));
    });
    await one.flow.node('a').drag({ x: 50, y: 0 });
    expect(position(other, 'a')).toEqual({ x: 0, y: 0 });
    expect(inDoc(boards.get('one') ?? new YMap(), 'n:a')).toMatchObject({ position: { x: 50, y: 0 } });
  });

  it('has two diagrams that begin the same in one document, whoever fills which first', async () => {
    const docs = [new Doc(), new Doc()];
    const pages = docs.map(async (doc, index) => {
      const names = index === 0 ? ['one', 'two'] : ['two', 'one'];
      return Promise.all(
        names.map((name) =>
          open(OnFlow, (page) => {
            page.doc.set(doc.getMap(name));
          }),
        ),
      );
    });
    const all = (await Promise.all(pages)).flat();
    connect(...docs);
    for (const { flow } of all) await flow.settle();
    for (const { diagram } of all) expect(diagram()).toEqual({ nodes: startNodes(), edges: startEdges() });
    for (const name of ['one', 'two']) {
      expect(docs[0]?.getMap(name).toJSON()).toEqual(docs[1]?.getMap(name).toJSON());
      expect(docs[0]?.getMap(name).size).toBe(6);
    }
  });

  it('says what is wrong with a map that is in no document', async () => {
    const { page, flow } = await open(OnFlow, ({ doc }) => {
      doc.set(new YMap());
    });
    expect(page.errors).toEqual([expect.stringContaining('is in no document')]);
    await flow.node('a').drag({ x: 50, y: 0 });
  });
});

describe('what one does and the others see', () => {
  it('is one transaction on each side, and nothing comes back', async () => {
    const { ada, ben } = await two();
    const sent: unknown[] = [];
    ada.doc.on('update', (_: Uint8Array, origin: unknown) => sent.push(origin));
    const answers = vi.fn();
    ben.doc.on('afterTransaction', ({ local, changed }: { local: boolean; changed: Map<unknown, unknown> }) => {
      if (local && changed.size > 0) answers();
    });
    ada.flow.runtime.transactions.transact(() => {
      ada.flow.runtime.nodes.addNodes({ id: 'new', position: { x: 0, y: 500 }, data: {} });
      ada.flow.runtime.edges.addEdges({ id: 'an', source: 'a', target: 'new', animated: true });
      ada.flow.runtime.nodes.updateNode('b', { className: 'red', hidden: false });
    });
    await ben.flow.settle();
    expect(sent).toHaveLength(1);
    expect(ben.steps.map(({ meta }) => meta)).toEqual([{ origin: 'remote', label: 'collab' }]);
    expect(answers).not.toHaveBeenCalled();
    expect(ben.diagram()).toEqual(ada.diagram());
    expect(ben.page.nodes().at(-1)?.id).toBe('new');
  });

  it('is a drag while it goes on, once for each frame, and a cancelled one goes back', async () => {
    const { ada, ben } = await two();
    const updates = vi.fn();
    ada.doc.on('update', updates);
    const { driver } = ada.flow;
    driver.down({ x: 20, y: 20 }, { on: ada.flow.node('a').element });
    const seen: number[] = [];
    for (const x of [30, 40, 50, 60, 70, 80]) {
      driver.move({ x, y: 20 });
      driver.move({ x: x + 5, y: 20 });
      if (x % 20 === 0) {
        await ada.flow.advance(16);
        seen.push(position(ben, 'a').x);
      }
    }
    expect(updates).toHaveBeenCalledTimes(3);
    expect(seen).toEqual([...seen].sort((one, other) => one - other));
    expect(new Set(seen).size).toBe(3);
    expect(position(ben, 'a')).toEqual(position(ada, 'a'));
    expect(ben.page.nodes()[0]).not.toHaveProperty('dragging');
    driver.cancel();
    await ada.flow.advance(16);
    expect(position(ada, 'a')).toEqual({ x: 0, y: 0 });
    expect(position(ben, 'a')).toEqual({ x: 0, y: 0 });
  });

  it('is not the selection, and not what the browser has measured', async () => {
    const { ada, ben } = await two();
    const updates = vi.fn();
    ada.doc.on('update', updates);
    ada.flow.runtime.selection.replace({ nodes: ['a'], edges: ['ab'] });
    ada.flow.runtime.transactions.commit(
      { nodeChanges: [{ id: 'a', type: 'dimensions', dimensions: { width: 99, height: 99 } }] },
      { label: 'measure' },
    );
    await ada.flow.advance(50);
    expect(updates).not.toHaveBeenCalled();
    // Nor does a remote change take the selection away.
    await ben.flow.node('a').drag({ x: 10, y: 0 });
    expect(ada.flow.runtime.selection.nodeIds()).toEqual(['a']);
    expect(ada.flow.runtime.selection.edgeIds()).toEqual(['ab']);
  });

  it('leaves alone what somebody else writes into another field or another key of the data', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    await ada.flow.node('a').drag({ x: 70, y: 0 });
    ada.flow.runtime.nodes.updateNodeData('a', { from: 'Ada' });
    ada.flow.runtime.edges.updateEdgeData('ab', { from: 'Ada' });
    ben.flow.runtime.nodes.updateNode('a', { className: 'mine', width: 200 });
    ben.flow.runtime.nodes.updateNodeData('a', { note: 'Ben' });
    ben.flow.runtime.edges.updateEdgeData('ab', { note: 'Ben' });
    connect(ada.doc, ben.doc);
    await ada.flow.settle();
    expect(ada.diagram()).toEqual(ben.diagram());
    expect(ada.diagram().nodes[0]).toEqual({
      id: 'a',
      position: { x: 70, y: 0 },
      className: 'mine',
      width: 200,
      data: { label: 'A', from: 'Ada', note: 'Ben' },
    });
    expect(ada.diagram().edges[0]?.data).toEqual({ weight: 1, from: 'Ada', note: 'Ben' });
  });

  it('is a field that goes, a key of the data that goes, data that is replaced and a node that is replaced', async () => {
    const { ada, ben } = await two();
    const { nodes, transactions } = ada.flow.runtime;
    nodes.updateNode('a', { className: 'red', zIndex: 3 });
    nodes.updateNodeData('a', { one: 1, two: [1, { deep: null }] });
    await ben.flow.settle();
    expect(ben.diagram()).toEqual(ada.diagram());
    transactions.commit({ nodeChanges: [{ id: 'a', type: 'update', item: { zIndex: 4 }, unset: ['className'] }] });
    nodes.updateNodeData('a', { two: 2, three: 3 }, { replace: true });
    nodes.updateNode('b', { id: 'b', position: { x: 1, y: 1 }, data: { only: true } }, { replace: true });
    transactions.commit({ edgeChanges: [{ id: 'ab', type: 'update', item: {}, unset: ['data'] }] });
    await ben.flow.settle();
    expect(ben.diagram()).toEqual(ada.diagram());
    expect(ben.diagram().nodes.slice(0, 2)).toEqual([
      { id: 'a', position: { x: 0, y: 0 }, zIndex: 4, data: { two: 2, three: 3 } },
      { id: 'b', position: { x: 1, y: 1 }, data: { only: true } },
    ]);
    expect(ben.diagram().edges).toEqual([{ id: 'ab', source: 'a', target: 'b' }]);
  });

  it('is a resize', async () => {
    const { ada, ben } = await two();
    ada.flow.runtime.transactions.commit({
      nodeChanges: [
        { id: 'group', type: 'dimensions', dimensions: { width: 400, height: 250 }, setAttributes: true },
        { id: 'a', type: 'dimensions', dimensions: { width: 90, height: 40 }, setAttributes: 'width' },
      ],
    });
    await ben.flow.settle();
    expect(ben.diagram().nodes.find(({ id }) => id === 'group')).toMatchObject({ width: 400, height: 250 });
    expect(ben.diagram().nodes[0]).toMatchObject({ width: 90 });
    expect(ben.diagram().nodes[0]).not.toHaveProperty('height');
  });

  it('is seen by the interceptors of the others, with its origin, and what they make of it is not sent back', async () => {
    const { ada, ben } = await two();
    const origins: string[] = [];
    ben.flow.runtime.transactions.intercept((changes, next, meta) => {
      origins.push(meta.origin);
      next({
        ...changes,
        nodeChanges: changes.nodeChanges.map((change) =>
          change.type === 'position' && change.position
            ? { ...change, position: { ...change.position, y: 8 } }
            : change,
        ),
      });
    });
    await ada.flow.node('a').drag({ x: 10, y: 0 });
    expect(origins).not.toHaveLength(0);
    expect(new Set(origins)).toEqual(new Set(['remote']));
    expect(position(ben, 'a')).toEqual({ x: 10, y: 8 });
    expect(position(ada, 'a')).toEqual({ x: 10, y: 0 });
  });

  it('goes on after an interceptor of the application has thrown', async () => {
    const { ada, ben } = await two();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stop = ben.flow.runtime.transactions.intercept(() => {
      throw new Error('not today');
    });
    ada.flow.runtime.nodes.addNodes({ id: 'new', position: { x: 0, y: 500 }, data: { n: 1 } });
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
    stop();
    ben.collab.publish();
    expect(ada.flow.nodeIds()).toContain('new');
    // What was missed comes with the next change of it.
    ada.flow.runtime.nodes.updateNodeData('new', { n: 2 });
    await ben.flow.settle();
    expect(ben.diagram()).toEqual(ada.diagram());
  });

  it('is a transaction of its own when an update comes in the middle of a transact()', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    await ada.flow.node('a').drag({ x: 10, y: 0 });
    ben.flow.runtime.transactions.transact(() => {
      ben.flow.runtime.nodes.updateNode('b', { className: 'mine' });
      connect(ada.doc, ben.doc);
    });
    await ben.flow.settle();
    expect(ben.steps.map(({ meta }) => meta.origin)).toEqual(['remote', 'api']);
    expect(ben.diagram()).toEqual(ada.diagram());
  });
});

describe('the order', () => {
  it('is the same for everybody, and one element that moves is one number', async () => {
    const { ada, ben } = await two();
    ada.flow.runtime.nodes.setNodes((nodes) => [...nodes.slice(1), ...nodes.slice(0, 1)]);
    await ben.flow.settle();
    expect(ben.flow.nodeIds()).toEqual(['b', 'group', 'child', 'a']);
    const orders = ['a', 'b', 'group', 'child'].map(
      (id) => (inDoc(ada.map, `n:${id}`) as Record<string, unknown>)['$order'],
    );
    expect(orders).toEqual([4, 1, 2, 3]);
  });

  it('is the same after both have added and moved something at the same time', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    ada.flow.runtime.nodes.addNodes({ id: 'from-ada', position: { x: 0, y: 500 }, data: {} });
    ada.flow.runtime.nodes.setNodes((nodes) => [...nodes].sort((one, other) => (one.id < other.id ? -1 : 1)));
    ben.flow.runtime.nodes.addNodes([
      { id: 'from-ben', position: { x: 0, y: 600 }, data: {} },
      { id: 'too', position: { x: 0, y: 700 }, data: {} },
    ]);
    connect(ada.doc, ben.doc);
    await ada.flow.settle();
    expect(ada.flow.nodeIds()).toHaveLength(7);
    expect(ben.flow.nodeIds()).toEqual(ada.flow.nodeIds());
    expect(ben.page.nodes().map(({ id }) => id)).toEqual(ada.flow.nodeIds());
  });
});

describe('what is deleted while somebody else works on it', () => {
  it('takes along what the other one has hung on it at that moment, and brings it back', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    await ada.flow.node('b').delete();
    await ada.flow.node('group').delete();
    ben.flow.runtime.nodes.addNodes({ id: 'new', parentId: 'group', position: { x: 5, y: 5 }, data: {} });
    ben.flow.runtime.edges.addEdges([
      { id: 'nb', source: 'a', target: 'b' },
      { id: 'na', source: 'new', target: 'a' },
    ]);
    const reconnected = connect(ada.doc, ben.doc);
    await ada.flow.settle();
    for (const client of [ada, ben]) {
      expect(client.diagram()).toEqual({ nodes: [startNodes()[0]], edges: [] });
    }
    // What was hung on it is still in the document, and after an undo everything is there.
    for (const { inverse } of ada.steps.filter(({ meta }) => !['remote', 'history'].includes(meta.origin)).reverse()) {
      ada.flow.runtime.transactions.commit(inverse, { origin: 'history' });
    }
    await ada.flow.settle();
    expect(ada.flow.nodeIds().sort()).toEqual(['a', 'b', 'child', 'group', 'new']);
    expect(ada.flow.edgeIds().sort()).toEqual(['ab', 'na', 'nb']);
    expect(ben.diagram()).toEqual(ada.diagram());
    reconnected();
  });

  it('is gone for whoever drags it, and the drag does not bring it back', async () => {
    const { ada, ben } = await two();
    const { driver } = ada.flow;
    driver.down({ x: 20, y: 20 }, { on: ada.flow.node('a').element });
    driver.move({ x: 60, y: 20 });
    driver.move({ x: 80, y: 20 });
    // Not sent yet.
    await ben.flow.node('a').delete();
    expect(ada.flow.nodeIds()).toEqual(['b', 'group', 'child']);
    await ada.flow.advance(16);
    driver.move({ x: 90, y: 20 });
    driver.up();
    await ada.flow.advance(16);
    expect(ada.map.has('n:a')).toBe(false);
    expect(ada.diagram()).toEqual(ben.diagram());
    expect(ada.diagram().edges).toEqual([]);
  });

  it('shows an edge that is added under the id of a hidden one, and lets it go again', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    await ada.flow.node('b').delete();
    ben.flow.runtime.edges.addEdges({ id: 'new', source: 'a', target: 'b' });
    connect(ada.doc, ben.doc);
    await ada.flow.settle();
    expect(ada.flow.edgeIds()).toEqual([]);
    ada.flow.runtime.edges.addEdges({ id: 'new', source: 'a', target: 'group' });
    await ben.flow.settle();
    expect(ben.flow.edgeIds()).toEqual(['new']);
    await ben.flow.edge('new').delete();
    await ada.flow.settle();
    expect(ada.flow.edgeIds()).toEqual([]);
  });

  it('stays what it was while an update is missing that comes later', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    const updates: Uint8Array[] = [];
    ada.doc.on('update', (update: Uint8Array) => updates.push(update));
    const { nodes } = ada.flow.runtime;
    nodes.updateNode('b', { position: { x: 5, y: 5 } });
    nodes.updateNode('a', { position: { x: 1, y: 1 } });
    nodes.updateNode('a', { position: { x: 2, y: 2 } });
    ben.flow.runtime.selection.replace({ nodes: ['a'], edges: [] });
    for (const update of updates.reverse()) {
      applyUpdate(ben.doc, update);
      expect(ben.flow.nodeIds()).toEqual(['a', 'b', 'group', 'child']);
    }
    await ben.flow.settle();
    expect(position(ben, 'a')).toEqual({ x: 2, y: 2 });
    expect(position(ben, 'b')).toEqual({ x: 5, y: 5 });
    expect(ben.flow.runtime.selection.nodeIds()).toEqual(['a']);
    expect(ben.page.errors).toEqual([]);
  });

  it('shows two nodes that were put into each other, and heals', async () => {
    const { ada, ben, disconnect } = await two();
    disconnect();
    ada.flow.runtime.nodes.updateNode('a', { parentId: 'b', extent: 'parent' });
    ben.flow.runtime.nodes.updateNode('b', { parentId: 'a' });
    connect(ada.doc, ben.doc);
    await ada.flow.settle();
    expect(ben.diagram()).toEqual(ada.diagram());
    expect(ada.diagram().nodes[0]).toEqual(startNodes()[0]);
    expect(ada.diagram().nodes[1]).toMatchObject({ parentId: 'a' });
    // A change of the one that has lost its parent leaves it where it is.
    await ben.flow.node('a').drag({ x: 5, y: 0 });
    expect(ada.diagram().nodes[0]).not.toHaveProperty('parentId');
    ben.flow.runtime.nodes.changeParent('b', null);
    await ada.flow.settle();
    expect(ada.diagram().nodes[0]).toMatchObject({ parentId: 'b', extent: 'parent' });
    expect(ben.diagram()).toEqual(ada.diagram());
  });
});

describe('what the application writes to its own arrays', () => {
  it('is shared with publish()', async () => {
    const { ada, ben } = await two();
    const { page, collab, flow } = ada;
    page.nodes.update((nodes) => [
      ...nodes.filter(({ id }) => id !== 'b').map((node) => (node.id === 'a' ? { ...node, className: 'mine' } : node)),
      { id: 'new', position: { x: 0, y: 500 }, data: {} },
    ]);
    page.edges.set([{ id: 'an', source: 'a', target: 'new' }]);
    // Not rendered yet.
    collab.publish();
    await flow.settle();
    expect(ben.flow.nodeIds()).toEqual(['a', 'group', 'child', 'new']);
    expect(ben.diagram()).toEqual(ada.diagram());
    const updates = vi.fn();
    ada.doc.on('update', updates);
    collab.publish();
    expect(updates).not.toHaveBeenCalled();
  });

  it('is shared with an edge that needs it, and stays while others work', async () => {
    const { ada, ben } = await two();
    ada.page.nodes.update((nodes) => [
      ...nodes,
      { id: 'box', position: { x: 0, y: 500 }, width: 300, height: 100, data: {} },
      { id: 'new', parentId: 'box', position: { x: 0, y: 0 }, data: {} },
    ]);
    await ada.flow.settle();
    ben.flow.runtime.nodes.addNodes({ id: 'theirs', position: { x: 0, y: 700 }, data: {} });
    await ada.flow.settle();
    expect(ada.flow.nodeIds()).toContain('new');
    expect(ben.flow.nodeIds()).not.toContain('new');
    ada.flow.runtime.edges.addEdges({ id: 'an', source: 'a', target: 'new' });
    await ben.flow.settle();
    expect(ben.flow.edgeIds()).toEqual(['ab', 'an']);
    expect(ben.diagram().nodes.find(({ id }) => id === 'new')).toMatchObject({ parentId: 'box' });
    expect(ben.flow.nodeIds()).toEqual(ada.flow.nodeIds());
  });
});

describe('every way to give a flow its elements', () => {
  it.each([OnProvider, WithDefault, Controlled])('works', async (type) => {
    const ada = await open(type);
    const ben = await open(OnFlow, ({ doc }) => {
      doc.set(ada.doc);
    });
    expect(ben.diagram()).toEqual(ada.diagram());
    await ada.flow.node('a').drag({ x: 40, y: 0 });
    await ada.flow.connect({ source: 'b', target: 'a' });
    if (type === Controlled) {
      ada.page.edges.update((edges) => [...edges, { id: 'own', source: 'b', target: 'a' }]);
      ada.collab.publish();
    }
    await ada.flow.settle();
    expect(position(ben, 'a')).toEqual({ x: 40, y: 0 });
    expect(ben.flow.edgeIds()).toHaveLength(2);
    await ben.flow.node('b').drag({ x: 0, y: 40 });
    ben.flow.runtime.nodes.addNodes({ id: 'new', position: { x: 0, y: 500 }, data: {} });
    ben.flow.runtime.nodes.updateNode('new', { position: { x: 0, y: 600 } });
    await ada.flow.settle();
    await ada.flow.settle();
    expect(ada.diagram()).toEqual(ben.diagram());
    ben.flow.runtime.transactions.transact(() => {
      ben.flow.runtime.nodes.addNodes({ id: 'both', position: { x: 0, y: 700 }, data: {} });
      ben.flow.runtime.edges.addEdges({ id: 'an', source: 'a', target: 'both' });
    });
    await ada.flow.settle();
    expect(ben.flow.edgeIds()).toContain('an');
    expect(ada.diagram()).toEqual(ben.diagram());
    await ben.flow.node('b').delete();
    await ada.flow.settle();
    expect(ada.flow.nodeIds()).toEqual(['a', 'group', 'child', 'new', 'both']);
    expect(ada.diagram()).toEqual(ben.diagram());
  });
});

it('sends the last step when the flow is destroyed in the middle of a drag, and nothing after that', async () => {
  const { ada, ben } = await two();
  const { driver } = ada.flow;
  driver.down({ x: 20, y: 20 }, { on: ada.flow.node('a').element });
  driver.move({ x: 60, y: 20 });
  driver.move({ x: 80, y: 20 });
  ada.page.shown.set(false);
  await ben.flow.settle();
  // Whether the drag has ended there or was taken back: both have the same.
  expect((inDoc(ada.map, 'n:a') as { position: unknown }).position).toEqual(position(ben, 'a'));
  await ben.flow.node('b').drag({ x: 10, y: 0 });
  expect(inDoc(ada.map, 'n:b')).toMatchObject({ position: { x: 310, y: 0 } });
  ada.collab.publish();
  expect(ada.collab.participants()).toEqual([]);
});
