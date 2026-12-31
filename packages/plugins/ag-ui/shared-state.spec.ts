import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConnectionMode } from '@wireloom/kernel';
import type { Node } from '@wireloom/primitives';
import { Asked, idle, open } from './ag-ui-page.test-d';

const replace = (path: string, value: unknown) => ({ op: 'replace', path, value });
const add = (path: string, value: unknown) => ({ op: 'add', path, value });
const remove = (path: string) => ({ op: 'remove', path });
const allow = { confirm: () => true };

describe('the shared state', () => {
  it('is the diagram by id, and keeps the element that has not changed', async () => {
    const { agUi, flow, page } = await open();
    const { nodes = {}, edges = {} } = agUi.state();
    expect(Object.keys(nodes)).toEqual(['a', 'b', 'group', 'child']);
    expect(nodes['a']).toMatchObject({ id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' } });
    expect(edges['ab']).toMatchObject({ id: 'ab', source: 'a', target: 'b' });
    page.nodes.update((all) => all.map((node) => (node.id === 'b' ? { ...node, position: { x: 1, y: 1 } } : node)));
    await flow.settle();
    expect(agUi.state().nodes?.['a']).toBe(nodes['a']);
    expect(agUi.state().nodes?.['b']).toMatchObject({ position: { x: 1, y: 1 } });
  });

  it('has only the lists agents may read', async () => {
    const { agUi } = await open({ expose: ['graph.getEdges'] });
    expect(Object.keys(agUi.state())).toEqual(['edges']);
  });

  it('can only be read without the tool graph.patch', async () => {
    const { page, delta, refusal, agUi } = await open({ expose: ['graph.getNodes', 'graph.getEdges'] });
    await delta(replace('/nodes/a/position/x', 5));
    expect(refusal()).toEqual(['unavailable']);
    expect(page.transactions).toEqual([]);
    expect(agUi.state().nodes).toBeDefined();
  });
});

describe('looks in the shared state', () => {
  it('are changed as asked, and one that is not harmless changes nothing', async () => {
    const { page, delta, refusal } = await open();
    await delta(add('/nodes/a/style', { background: 'gold' }), add('/edges/ab/markerEnd', { type: 'arrow' }));
    expect(refusal()).toBeUndefined();
    expect(page.nodes().find(({ id }) => id === 'a')?.style).toEqual({ background: 'gold' });
    expect(page.edges()[0]?.markerEnd).toEqual({ type: 'arrow' });
    const before = page.nodes();
    await delta(add('/nodes/a/style/background', 'url(https://example.com/?a)'));
    expect(refusal()).toBeDefined();
    expect(page.nodes()).toEqual(before);
  });

  it('may keep what the application has set, also what an agent could not', async () => {
    const { page, flow, delta, refusal } = await open();
    page.nodes.update((all) =>
      all.map((node) => (node.id === 'a' ? { ...node, style: { position: 'static' } } : node)),
    );
    await flow.settle();
    await delta(add('/nodes/a/style/color', 'red'));
    expect(refusal()).toBeUndefined();
    expect(page.nodes().find(({ id }) => id === 'a')?.style).toEqual({ position: 'static', color: 'red' });
  });
});

describe('an agent with full access', () => {
  it('writes every field of an element, and no code', async () => {
    const { page, delta, refusal } = await open({ access: 'full' });
    const node = () => page.nodes().find(({ id }) => id === 'a');
    await delta(
      add('/nodes/a/style', { background: 'url(https://example.com/a.png)' }),
      add('/nodes/a/class', 'card'),
      add('/edges/ab/class', 'hot'),
    );
    expect(refusal()).toBeUndefined();
    expect(node()).toMatchObject({ class: 'card', style: { background: 'url(https://example.com/a.png)' } });
    expect(page.edges()[0]?.class).toBe('hot');
    const before = page.nodes();
    await delta(add('/nodes/a/domAttributes', { onclick: 'alert(1)' }));
    expect(refusal()).toEqual(['rejected', '/nodes/a/domAttributes/onclick']);
    expect(page.nodes()).toEqual(before);
  });

  it('asks before a person may do more, also by taking a lock away', async () => {
    const confirm = vi.fn(() => false);
    const { page, delta, refusal } = await open({ access: 'full', confirm });
    await delta(add('/nodes/a/draggable', false));
    expect(confirm).not.toHaveBeenCalled();
    await delta(remove('/nodes/a/draggable'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(refusal()).toEqual(['rejected']);
    expect(page.nodes().find(({ id }) => id === 'a')?.draggable).toBe(false);
  });

  it('is nothing an agent has by itself', async () => {
    const confirm = vi.fn(() => false);
    const { page, flow, delta, refusal } = await open({ confirm });
    await delta(add('/nodes/a/class', 'card'));
    expect(refusal()).toBeDefined();
    // What the application allows for an edge is no wish of the agent that moves its end.
    page.edges.update((edges) => edges.map((edge) => ({ ...edge, deletable: true })));
    await flow.settle();
    await delta(replace('/edges/ab/target', 'group'));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('a snapshot', () => {
  it('replaces the diagram in one transaction of the agent, and can be taken back', async () => {
    const { page, flow, snapshot, agUi, refusal } = await open(allow);
    const before = page.nodes();
    await snapshot({
      nodes: {
        a: { position: { x: 10, y: 0 }, data: { label: 'A' } },
        inner: { position: { x: 1, y: 1 }, parentId: 'outer', data: {} },
        outer: { position: { x: 500, y: 0 }, width: 200, height: 200 },
      },
      edges: { new: { source: 'a', target: 'outer' } },
    });
    expect(refusal()).toBeUndefined();
    expect(page.nodes().map(({ id }) => id)).toEqual(['a', 'outer', 'inner']);
    expect(page.edges()).toMatchObject([{ id: 'new', source: 'a', target: 'outer' }]);
    expect(page.transactions.map(({ meta }) => [meta.origin, meta.label])).toEqual([['agent', 'STATE_SNAPSHOT']]);
    expect(page.deleted).toEqual(['b group child ab']);
    expect(Object.keys(agUi.state().nodes ?? {})).toEqual(['a', 'outer', 'inner']);
    const [transaction] = page.transactions;
    if (!transaction) throw new Error('There is a transaction.');
    flow.runtime.transactions.commit(transaction.inverse);
    await flow.settle();
    const shape = (nodes: readonly Node[]) => nodes.map(({ id, position, parentId }) => ({ id, position, parentId }));
    expect(shape(page.nodes())).toEqual(shape(before));
    expect(page.edges().map(({ id }) => id)).toEqual(['ab']);
  });

  it('that is the state itself changes nothing', async () => {
    const { page, agUi, snapshot, refusal } = await open();
    await snapshot(JSON.parse(JSON.stringify(agUi.state())));
    expect(refusal()).toBeUndefined();
    expect(page.transactions).toEqual([]);
  });

  it.each<[string, unknown, string[]]>([
    ['nothing', undefined, ['']],
    ['a text', 'x', ['']],
    ['an empty object', {}, ['/nodes', '/edges']],
    ['a list of nodes', { nodes: [], edges: {} }, ['/nodes']],
    ['another member', { nodes: {}, edges: {}, viewport: {} }, ['/viewport']],
    ['a node that is none', { nodes: { a: 7 }, edges: {} }, ['/nodes/a']],
    ['a node without a place', { nodes: { n: { data: {} } }, edges: {} }, ['/nodes/n/position']],
    ['another id inside', { nodes: { n: { id: 'm', position: { x: 0, y: 0 } } }, edges: {} }, ['/nodes/n/id']],
    [
      'an edge to nowhere',
      { nodes: {}, edges: { e: { source: 'x', target: 'y' } } },
      ['/edges/e/source', '/edges/e/target'],
    ],
    [
      'a parent that is not there',
      { nodes: { n: { position: { x: 0, y: 0 }, parentId: 'x' } }, edges: {} },
      ['/nodes/n/parentId'],
    ],
    [
      'a node in itself',
      { nodes: { n: { position: { x: 0, y: 0 }, parentId: 'n' } }, edges: {} },
      ['/nodes/n/parentId'],
    ],
    ['an empty id', { nodes: { '': { position: { x: 0, y: 0 } } }, edges: {} }, ['/nodes/']],
  ])('is refused as a whole with %s', async (_, value, paths) => {
    const { page, snapshot, refusal } = await open(allow);
    const before = page.nodes();
    await snapshot(value);
    expect(refusal()?.slice(1)).toEqual(paths);
    expect(page.nodes()).toBe(before);
    expect(page.transactions).toEqual([]);
  });

  it('with prototype keys is refused', async () => {
    const { page, snapshot, refusal } = await open(allow);
    await snapshot(JSON.parse('{"nodes": {"__proto__": {"position": {"x": 0, "y": 0}}}, "edges": {}}'));
    expect(refusal()?.[0]).toBe('invalid-input');
    expect(page.nodes()).toHaveLength(4);
  });

  it('of 5,000 nodes is one transaction', async () => {
    const { page, snapshot, refusal } = await open(allow);
    const ids = Array.from({ length: 5_000 }, (_, index) => `n${String(index)}`);
    await snapshot({
      nodes: Object.fromEntries(
        ids.map((id, i) => [id, { position: { x: (i % 100) * 200, y: Math.floor(i / 100) * 100 }, data: { i } }]),
      ),
      edges: Object.fromEntries(ids.slice(1).map((id, i) => [id, { source: `n${String(i)}`, target: id }])),
    });
    expect(refusal()).toBeUndefined();
    expect([page.nodes().length, page.edges().length]).toEqual([5_000, 4_999]);
    expect(page.transactions).toHaveLength(1);
  }, 60_000);
});

describe('a delta', () => {
  it('is one transaction, whatever it changes', async () => {
    const { page, delta, node, edge, refusal } = await open(allow);
    await delta(
      replace('/nodes/a/position', { x: 40, y: 40 }),
      add('/nodes/a/data/color', 'red'),
      remove('/nodes/b/data/label'),
      add('/nodes/c', { position: { x: 600, y: 0 }, data: { label: 'C' } }),
      add('/edges/bc', { source: 'b', target: 'c' }),
      add('/edges/ab/label', 'yes'),
      add('/edges/ab/data', { weight: 1 }),
      remove('/nodes/child'),
    );
    expect(refusal()).toBeUndefined();
    expect(node('a')).toMatchObject({ position: { x: 40, y: 40 }, data: { label: 'A', color: 'red' } });
    expect(node('b')?.data).toEqual({});
    expect(node('c')?.data).toEqual({ label: 'C' });
    expect(node('child')).toBeUndefined();
    expect(edge('bc')).toMatchObject({ source: 'b', target: 'c' });
    expect(edge('ab')).toMatchObject({ label: 'yes', data: { weight: 1 } });
    expect(page.transactions.map(({ meta }) => [meta.origin, meta.label])).toEqual([['agent', 'STATE_DELTA']]);
    expect(page.deleted).toEqual(['child']);
  });

  it('that does not apply changes nothing, is reported, and the next input has the state as it is', async () => {
    const { page, delta, agUi, node, refusal } = await open();
    const before = agUi.state();
    await delta(replace('/nodes/a/position/x', 99), replace('/nodes/gone/position/x', 1));
    expect(refusal()).toEqual(['rejected', '/1/path']);
    expect(agUi.refused()?.error.message).toContain('was not changed');
    expect(page.transactions).toEqual([]);
    expect(agUi.state()).toBe(before);
    await delta(replace('/nodes/a/position/x', 99));
    expect(refusal()).toBeUndefined();
    expect(node('a')?.position.x).toBe(99);
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['no list', { op: 'remove', path: '/nodes/a' }],
    ['an unknown operation', [{ op: 'clear', path: '' }]],
    ['no path', [{ op: 'remove' }]],
    ['a path that is no text', [{ op: 'remove', path: 1 }]],
    [
      'a value with prototype keys',
      [JSON.parse('{"op":"add","path":"/nodes/a/data/x","value":{"__proto__":{"y":1}}}')],
    ],
  ])('that is no patch is invalid: %s', async (_, value) => {
    const { page, send, refusal } = await open(allow);
    await send({ type: 'STATE_DELTA', delta: value });
    expect(refusal()?.[0]).toBe('invalid-input');
    expect(page.transactions).toEqual([]);
  });

  it.each(['selected', 'measured', 'draggable', 'className', 'extent'])(
    'cannot write %s, which is not for agents',
    async (field) => {
      const { page, delta, refusal } = await open(allow);
      await delta(add(`/nodes/a/${field}`, true));
      expect(refusal()).toEqual(['rejected', '/0/path']);
      await delta({ op: 'move', from: `/nodes/a/${field}`, path: '/nodes/a/data/x' });
      expect(refusal()).toEqual(['rejected', '/0/from']);
      expect(page.transactions).toEqual([]);
    },
  );

  it('may replace the root like a snapshot, and may not remove it', async () => {
    const { page, delta, refusal } = await open(allow);
    await delta(remove(''));
    expect(refusal()).toEqual(['rejected', '/0/path']);
    await delta(replace('', { nodes: { only: { position: { x: 0, y: 0 } } }, edges: {} }));
    expect(refusal()).toBeUndefined();
    expect(page.nodes().map(({ id }) => id)).toEqual(['only']);
  });

  it('reads ids with a slash and a tilde', async () => {
    const { delta, node, refusal } = await open(allow);
    await delta(add('/nodes/x~1y~0z', { position: { x: 0, y: 500 } }), replace('/nodes/x~1y~0z/position/x', 3));
    expect(refusal()).toBeUndefined();
    expect(node('x/y~z')?.position).toEqual({ x: 3, y: 500 });
  });

  it('puts a node into another parent and out of one', async () => {
    const { delta, node, refusal, page } = await open();
    await delta(
      replace('/nodes/b/position', { x: 5, y: 5 }),
      add('/nodes/b/parentId', 'group'),
      remove('/nodes/child/parentId'),
    );
    expect(refusal()).toBeUndefined();
    expect(node('b')).toMatchObject({ parentId: 'group', position: { x: 5, y: 5 } });
    expect(node('child')).not.toHaveProperty('parentId');
    expect(page.transactions).toHaveLength(1);
  });

  it('puts an edge on other nodes', async () => {
    const { delta, edge, refusal } = await open();
    await delta(replace('/edges/ab/target', 'group'));
    expect(refusal()).toBeUndefined();
    expect(edge('ab')).toMatchObject({ source: 'a', target: 'group' });
  });

  it('is applied after the one before it', async () => {
    const { send, node, page } = await open();
    await send(
      { type: 'STATE_DELTA', delta: [add('/nodes/a/data/n', 1)] },
      {
        type: 'STATE_DELTA',
        delta: [{ op: 'test', path: '/nodes/a/data/n', value: 1 }, replace('/nodes/a/data/n', 2)],
      },
    );
    expect(node('a')?.data['n']).toBe(2);
    expect(page.transactions).toHaveLength(2);
  });
});

describe('a move', () => {
  it('keeps to the extents, the parents first', async () => {
    const { page, flow, delta, node, refusal } = await open();
    page.nodes.update((nodes) =>
      nodes.map((each) => {
        if (each.id === 'child') return { ...each, extent: 'parent' as const };
        return each.id === 'a'
          ? {
              ...each,
              extent: [
                [0, 0],
                [400, 400],
              ] as [[number, number], [number, number]],
            }
          : each;
      }),
    );
    await flow.settle();
    page.transactions.length = 0;
    await delta(
      replace('/nodes/child/position', { x: 900, y: 900 }),
      replace('/nodes/group/position', { x: 100, y: 100 }),
      replace('/nodes/a/position', { x: -50, y: 9_000 }),
      add('/nodes/b/data/x', 1),
    );
    expect(refusal()).toBeUndefined();
    expect(node('group')?.position).toEqual({ x: 100, y: 100 });
    expect(node('child')?.position).toEqual({ x: 150, y: 160 });
    expect(node('a')?.position).toEqual({ x: 0, y: 360 });
    expect(page.transactions).toHaveLength(1);
  });
});

describe('what the application does not allow', () => {
  it('refuses the whole change: flags, options and guards of the flow', async () => {
    const { page, flow, delta, refusal } = await open(allow);
    const nodes = page.nodes();
    const tries = async (...paths: string[]) => {
      await flow.settle();
      page.transactions.length = 0;
      await delta(
        add('/nodes/group/data/x', 1),
        replace('/nodes/a/position/x', 5),
        remove('/nodes/b'),
        remove('/edges/ab'),
        add('/edges/new', { source: 'a', target: 'group' }),
      );
      expect(refusal()).toEqual(paths.length > 0 ? ['rejected', ...paths] : undefined);
      expect(page.transactions).toHaveLength(paths.length > 0 ? 0 : 1);
    };
    const withA = (more: Partial<Node>) => {
      page.nodes.set(nodes.map((node) => (node.id === 'a' ? { ...node, ...more } : node)));
    };

    withA({ draggable: false });
    await tries('/nodes/a/position');
    withA({ connectable: false });
    await tries('/edges/new');
    page.nodes.set(nodes.map((node) => (node.id === 'b' ? { ...node, deletable: false } : node)));
    await tries('/nodes/b');
    page.nodes.set(nodes);
    page.draggable.set(false);
    await tries('/nodes/a/position');
    page.draggable.set(true);
    page.beforeConnect.set(() => null);
    await tries('/edges/new');
    page.beforeConnect.set(undefined);
    page.beforeDelete.set(() => Promise.resolve(false));
    await tries('/nodes/b', '/edges/ab');
    page.beforeDelete.set(undefined);
    await tries();
  });

  it('refuses an edge that is there already, and one that must stay where it is', async () => {
    const { page, flow, delta, refusal } = await open(allow);
    await delta(add('/edges/again', { source: 'a', target: 'b' }));
    expect(refusal()).toEqual(['rejected', '/edges/again']);
    page.edges.update(([edge]) => (edge ? [{ ...edge, reconnectable: 'source' }] : []));
    await flow.settle();
    await delta(replace('/edges/ab/target', 'group'));
    expect(refusal()).toEqual(['rejected', '/edges/ab/target']);
  });

  it('attaches an edge only to a handle a person could use', async () => {
    const { page, flow, delta, edge, refusal } = await open(allow);
    const ports = { type: 'ports', data: {} };
    page.nodes.update((nodes) => [
      ...nodes,
      { ...ports, id: 'p', position: { x: 600, y: 0 } },
      { ...ports, id: 'q', position: { x: 600, y: 300 } },
    ]);
    await flow.settle();
    const connect = async (value: object) => {
      await delta(add('/edges/new', value));
      const isRefused = refusal() !== undefined;
      if (!isRefused) await delta(remove('/edges/new'));
      return !isRefused;
    };
    expect(await connect({ source: 'p', sourceHandle: 'out', target: 'q', targetHandle: 'in' })).toBe(true);
    expect(await connect({ source: 'p', sourceHandle: 'closed', target: 'q', targetHandle: 'in' })).toBe(false);
    expect(await connect({ source: 'p', sourceHandle: 'nowhere', target: 'q' })).toBe(false);
    expect(await connect({ source: 'p', sourceHandle: 'in', target: 'q', targetHandle: 'in' })).toBe(false);
    // The check of the handle itself.
    expect(await connect({ source: 'p', target: 'b' })).toBe(false);
    page.connectionMode.set(ConnectionMode.Loose);
    await flow.settle();
    expect(await connect({ source: 'q', sourceHandle: 'in', target: 'p', targetHandle: 'out' })).toBe(true);

    // Without a name it is the first one, also to find out that the edge is there already.
    await delta(add('/edges/first', { source: 'p', target: 'q' }));
    expect(edge('first')).toMatchObject({ sourceHandle: 'out', targetHandle: 'in' });
    expect(await connect({ source: 'p', target: 'q' })).toBe(false);
    expect(refusal()).toEqual(['rejected', '/edges/new']);
  });

  it('goes by the last measurement of a node that is not on the screen', async () => {
    const { page, flow, delta, edge, refusal } = await open(allow);
    vi.spyOn(flow.runtime.handles, 'handlesOf').mockReturnValue([]);
    await delta(add('/edges/ag', { source: 'a', target: 'group' }));
    expect(refusal()).toBeUndefined();
    await delta(add('/edges/bg', { source: 'b', sourceHandle: 'nowhere', target: 'group' }));
    expect(refusal()).toEqual(['rejected', '/edges/bg']);
    vi.spyOn(flow.runtime.nodes, 'handles').mockReturnValue(undefined);
    await delta(add('/edges/bg', { source: 'b', sourceHandle: 'unknown', target: 'group' }));
    expect(edge('bg')).toMatchObject({ sourceHandle: 'unknown' });
    expect(page.transactions).toHaveLength(2);
  });

  it('refuses to delete a node whose child or edge must stay', async () => {
    const { page, flow, delta, refusal } = await open(allow);
    page.nodes.update((nodes) => nodes.map((node) => (node.id === 'child' ? { ...node, deletable: false } : node)));
    page.edges.update((edges) => edges.map((edge) => ({ ...edge, deletable: false })));
    await flow.settle();
    await delta(remove('/nodes/group'), remove('/nodes/child'));
    expect(refusal()).toEqual(['rejected', '/nodes/child', '/nodes/group']);
    await delta(remove('/nodes/a'));
    expect(refusal()).toEqual(['rejected', '/nodes/a']);
    expect(page.transactions).toEqual([]);
  });

  it('refuses a new element on a node that goes with its parent, which the agent may not even see', async () => {
    const { page, delta, refusal } = await open(allow);
    // `child` is left where it is, and goes with `group` all the same.
    await delta(
      remove('/nodes/group'),
      add('/nodes/n', { position: { x: 0, y: 0 }, parentId: 'child' }),
      add('/edges/in', { source: 'a', target: 'child' }),
      add('/edges/out', { source: 'child', target: 'a' }),
    );
    expect(refusal()).toEqual(['rejected', '/nodes/n/parentId', '/edges/in/target', '/edges/out/source']);
    expect(page.transactions).toEqual([]);
  });

  it('keeps a child that moves out before its parent goes', async () => {
    const { page, delta, node, refusal } = await open(allow);
    await delta(remove('/nodes/child/parentId'), remove('/nodes/group'));
    expect(refusal()).toBeUndefined();
    expect(node('child')).toBeDefined();
    expect(node('group')).toBeUndefined();
    expect(page.deleted).toEqual(['group']);
  });

  it('asks a guard while the node it is about is there, and takes its answer', async () => {
    const seen: unknown[] = [];
    const { page, flow, delta, edge, refusal } = await open(allow);
    page.beforeConnect.set((connection) => {
      seen.push(flow.runtime.nodes.node(connection.target)?.id);
      return Promise.resolve({ ...connection, id: 'guard', label: 'asked' });
    });
    await flow.settle();
    await delta(
      add('/nodes/c', { position: { x: 0, y: 0 } }),
      add('/edges/ac', { source: 'a', target: 'c' }),
      add('/edges/bc', { source: 'b', target: 'c' }),
    );
    expect(refusal()).toBeUndefined();
    expect(seen).toEqual(['c', 'c']);
    expect(edge('ac')).toMatchObject({ target: 'c', label: 'asked' });
    expect(edge('bc')).toBeDefined();
    expect(page.transactions).toHaveLength(1);
  });

  it('reports an error of the application, and tells the agent nothing of it', async () => {
    const { page, flow, delta, agUi, refusal } = await open(allow);
    const report = vi.spyOn(flow.runtime.diagnostics, 'report').mockImplementation(() => undefined);
    page.beforeDelete.set(() => {
      throw new Error('secret: the database is down');
    });
    await flow.settle();
    await delta(remove('/nodes/a'));
    expect(refusal()).toEqual(['failed']);
    expect(JSON.stringify(agUi.refused())).not.toContain('secret');
    expect(report).toHaveBeenCalledWith('state-failed', expect.stringContaining('secret'));
    expect(page.nodes()).toHaveLength(4);
  });
});

describe('a change that deletes something', () => {
  it('asks the application as graph.patch does, with everything that goes', async () => {
    const asked = new Asked();
    const { page, agUi, refusal } = await open({ confirm: asked.confirm, prefix: 'p_' });
    const change = agUi.handle({
      type: 'STATE_DELTA',
      delta: [remove('/nodes/a'), remove('/edges/ab'), add('/nodes/b/data/x', 1)],
    });
    await idle();
    expect(asked.calls).toMatchObject([
      {
        name: 'p_graph_patch',
        command: 'graph.patch',
        input: { update: { nodes: [{ id: 'b', data: { x: 1 } }] }, remove: { nodes: ['a'], edges: ['ab'] } },
      },
    ]);
    expect(page.transactions).toEqual([]);
    asked.answer(false);
    await change;
    expect(refusal()).toEqual(['rejected']);
    expect(page.nodes()).toHaveLength(4);
  });

  it('does not ask for one that deletes nothing', async () => {
    const asked = new Asked();
    const { delta, node } = await open({ confirm: asked.confirm });
    await delta(replace('/nodes/a/position/x', 5));
    expect(asked.calls).toEqual([]);
    expect(node('a')?.position.x).toBe(5);
  });

  it('is worked out again when the diagram has changed meanwhile, and refused when more would go', async () => {
    const asked = new Asked();
    const { page, flow, agUi, refusal, node } = await open({ confirm: asked.confirm });
    const event = { type: 'STATE_DELTA', delta: [remove('/nodes/a'), remove('/edges/ab')] };
    let change = agUi.handle(event);
    await idle();
    page.edges.update((edges) => [...edges, { id: 'ag', source: 'a', target: 'group' }]);
    await flow.settle();
    asked.answer(true);
    await change;
    expect(refusal()).toEqual(['rejected', '']);
    expect(node('a')).toBeDefined();

    change = agUi.handle(event);
    await idle();
    // Something else, which the change is not about.
    page.nodes.update((nodes) => nodes.map((each) => (each.id === 'b' ? { ...each, data: { label: 'mine' } } : each)));
    await flow.settle();
    asked.answer(true);
    await change;
    expect(refusal()).toBeUndefined();
    expect(node('a')).toBeUndefined();
    expect(node('b')?.data).toEqual({ label: 'mine' });
  });

  it('ends when the run is given up while it waits', async () => {
    const asked = new Asked();
    const { page, agUi, refusal } = await open({ confirm: asked.confirm });
    const change = agUi.handle({ type: 'STATE_DELTA', delta: [remove('/nodes/a')] });
    await idle();
    agUi.cancel();
    await change;
    expect(refusal()).toEqual(['unavailable']);
    expect(asked.calls[0]?.signal.aborted).toBe(true);
    expect(page.transactions).toEqual([]);
  });

  it('ends when the run is given up while a guard thinks', async () => {
    const { page, flow, agUi, refusal } = await open(allow);
    page.beforeDelete.set(() => new Promise(() => undefined));
    await flow.settle();
    const change = agUi.handle({ type: 'STATE_DELTA', delta: [remove('/nodes/a')] });
    await idle();
    agUi.cancel();
    await change;
    expect(refusal()?.[0]).toBe('unavailable');
    page.beforeConnect.set(() => new Promise(() => undefined));
    await flow.settle();
    const second = agUi
      .handle({ type: 'RUN_STARTED', runId: '2' })
      .then(() => agUi.handle({ type: 'STATE_DELTA', delta: [add('/edges/x', { source: 'a', target: 'group' })] }));
    await idle();
    agUi.cancel();
    await second;
    expect(refusal()?.[0]).toBe('unavailable');
    expect(page.transactions).toEqual([]);
  });

  it('runs without a confirm function, and development says that nobody was asked', async () => {
    const { flow, delta, node } = await open();
    const report = vi.spyOn(flow.runtime.diagnostics, 'report').mockImplementation(() => undefined);
    await delta(remove('/nodes/child'));
    expect(node('child')).toBeUndefined();
    expect(report).toHaveBeenCalledWith('no-confirmation', expect.any(String));
  });
});

describe('what the projection hides', () => {
  const project = {
    node: ({ id, position, data }: Node) =>
      id === 'b' ? {} : { id, position, data: { label: data['label'] ?? null } },
  };
  const secret = { label: 'A', price: 7 };
  const openWithSecret = async () => {
    const opened = await open({ ...allow, project });
    opened.page.nodes.update((nodes) =>
      nodes.map((node) => (node.id === 'a' ? { ...node, zIndex: 4, data: secret } : node)),
    );
    await opened.flow.settle();
    opened.page.transactions.length = 0;
    return opened;
  };

  it('is not in the state', async () => {
    const { agUi, flow } = await openWithSecret();
    const texts = JSON.stringify([agUi.state(), agUi.context()]);
    expect(texts).not.toContain('price');
    expect(Object.keys(agUi.state().nodes ?? {})).not.toContain('b');
    await flow.settle();
  });

  it('is not lost with a snapshot', async () => {
    const { agUi, node, page, snapshot, refusal } = await openWithSecret();
    const state = JSON.parse(JSON.stringify(agUi.state())) as { nodes: Record<string, { data: object }> };
    const { a } = state.nodes;
    await snapshot({ ...state, nodes: { ...state.nodes, a: { ...a, data: { label: 'New' } } } });
    expect(refusal()).toBeUndefined();
    expect(node('a')).toMatchObject({ zIndex: 4, data: { label: 'New', price: 7 } });
    expect(node('b')).toBeDefined();
    expect(page.edges()).toHaveLength(1);
  });

  it('cannot be written or found out', async () => {
    const { agUi, page, delta, refusal } = await openWithSecret();
    const answers: string[] = [];
    // The one is there and hidden, the other is not there.
    for (const field of ['price', 'nothing']) {
      await delta(add(`/nodes/a/data/${field}`, 1));
      answers.push(JSON.stringify(agUi.refused()).replaceAll(field, ''));
    }
    expect(answers[0]).toBe(answers[1]);
    expect(refusal()).toEqual(['rejected', '/nodes/a/data/nothing']);
    for (const id of ['b', 'nobody']) {
      await delta(replace(`/nodes/${id}/position`, { x: 1, y: 1 }));
      expect(refusal()).toEqual(['rejected', '/0/path']);
    }
    expect(page.transactions).toEqual([]);
  });

  it('stays when what is around it goes', async () => {
    const { delta, node, refusal } = await openWithSecret();
    await delta(remove('/nodes/a/data'));
    expect(refusal()).toBeUndefined();
    expect(node('a')?.data).toEqual({ price: 7 });
  });

  it('keeps an object and a list of which the agent sees only a part', async () => {
    const { page, flow, agUi, delta, node, refusal } = await open({
      ...allow,
      project: {
        node: ({ id, position, data }) => {
          const { shown } = (data['inner'] ?? {}) as { shown?: unknown };
          return { id, position, data: { inner: { shown }, list: ((data['list'] ?? []) as unknown[]).slice(0, 1) } };
        },
      },
    });
    const data = { inner: { shown: 1, hidden: 2 }, list: ['shown', 'hidden'] };
    page.nodes.update((nodes) => nodes.map((each) => (each.id === 'a' ? { ...each, data } : each)));
    await flow.settle();
    page.transactions.length = 0;
    expect(JSON.stringify(agUi.state())).not.toContain('hidden');
    for (const operation of [remove('/nodes/a/data/inner'), replace('/nodes/a/data/inner', 1)]) {
      await delta(operation);
      expect(refusal()).toEqual(['rejected', '/nodes/a/data/inner']);
    }
    await delta(add('/nodes/a/data/list/-', 'more'));
    expect(refusal()).toEqual(['rejected', '/nodes/a/data/list']);
    expect(page.transactions).toEqual([]);
    await delta(replace('/nodes/a/data/inner', { shown: 3 }));
    expect(node('a')?.data).toEqual({ ...data, inner: { shown: 3, hidden: 2 } });
  });
});

describe('a controlled flow', () => {
  it('emits what an agent wants, and applies nothing', async () => {
    const { page, flow, delta, refusal } = await open(allow);
    page.controlled.set(true);
    await flow.settle();
    const emitted: string[] = [];
    flow.runtime.events.on('nodeChanges', (changes) => {
      emitted.push(...changes.toArray().map(({ id, type }) => `${type} ${id}`));
    });
    const before = flow.runtime.nodes.list();
    await delta(replace('/nodes/a/position', { x: 5, y: 5 }));
    await delta(remove('/nodes/b'));
    expect(refusal()).toBeUndefined();
    expect(emitted).toEqual(['position a', 'remove b']);
    expect(flow.runtime.nodes.list()).toEqual(before);
    expect(page.transactions).toEqual([]);
  });
});

describe('what a change costs', () => {
  it('a delta that moves one node writes the signal of one node', async () => {
    const written: string[] = [];
    const { flow, delta, page } = await open();
    const { nodes, edges } = flow.runtime;
    TestBed.runInInjectionContext(() => {
      for (const id of nodes.ids()) effect(() => void written.push(nodes.node(id)?.id ?? ''));
      for (const id of edges.ids()) effect(() => void written.push(edges.edge(id)?.id ?? ''));
    });
    await flow.settle();
    expect(written).toHaveLength(5);
    written.length = 0;
    await delta(replace('/nodes/a/position', { x: 40, y: 40 }));
    expect(written).toEqual(['a']);
    expect(page.transactions[0]?.nodeChanges).toHaveLength(1);
  });
});

describe('the flow of a component that is gone', () => {
  it('is not changed any more', async () => {
    const { page, agUi, flow } = await open(allow);
    page.isShown.set(false);
    await flow.settle();
    await agUi.handle({ type: 'STATE_DELTA', delta: [remove('/nodes/a')] });
    expect(agUi.refused()?.error.code).toBe('unavailable');
    expect(page.nodes()).toHaveLength(4);
  });
});
