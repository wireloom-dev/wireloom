// How an agent makes nodes and edges look, and how it finds out which types there are.
import { signal } from '@angular/core';
import type { Edge, FlowToolResult, JsonSchema, Node } from '@wireloom/kernel';
import type { ElementType } from '@wireloom/primitives';
import type { AgentTypes } from '@wireloom/primitives/agent-tools';
import { openEditor, type Start } from './tools-page.test-d';

const task: JsonSchema = {
  type: 'object',
  properties: { label: { type: 'string' }, icon: { type: 'string', enum: ['star', 'bolt'] } },
  required: ['label'],
};
const types: AgentTypes = { nodes: { task: { description: 'A step with an icon.', data: task } } };

/** An editor whose kit draws `default` and, for the application, `task`. */
async function open(start: Start = {}, custom: readonly string[] = ['task']) {
  const session = await openEditor({ types, ...start });
  const nodes = signal<readonly ElementType[]>([
    { type: 'default', custom: false },
    ...custom.map((type) => ({ type, custom: true })),
  ]);
  const edges = signal<readonly ElementType[]>([{ type: 'default', custom: false }]);
  const disconnect = session.flow.runtime.elementTypes.connect({ nodes, edges });
  const { editor } = session;
  return {
    ...session,
    nodes,
    disconnect,
    node: (id: string): Node | undefined => editor.nodes()?.find((each) => each.id === id),
    edge: (id: string): Edge | undefined => editor.edges()?.find((each) => each.id === id),
  };
}
const issuesOf = (answer: FlowToolResult) => (answer.ok ? [] : (answer.error.issues ?? []));

describe('looks', () => {
  it('are set on new nodes and edges, in one step that undo takes back', async () => {
    const { result, node, editor, flow, committed, graph } = await open();
    const before = graph();
    await result('graph_patch', {
      add: {
        nodes: [{ id: 'n', data: { label: 'N' }, style: { background: '#ff6b4f', color: 'white', border: null } }],
        edges: [
          {
            source: 'a',
            target: 'n',
            label: 'paid',
            style: { stroke: 'teal', strokeWidth: 3 },
            labelStyle: { fill: 'teal' },
            markerEnd: { type: 'arrowclosed', color: 'teal' },
            markerStart: null,
          },
        ],
      },
    });
    expect(node('n')?.style).toEqual({ background: '#ff6b4f', color: 'white' });
    const made = editor.edges()?.at(-1);
    expect(made).toMatchObject({
      label: 'paid',
      style: { stroke: 'teal', strokeWidth: 3 },
      labelStyle: { fill: 'teal' },
      markerEnd: { type: 'arrowclosed', color: 'teal' },
    });
    expect(made).not.toHaveProperty('markerStart');
    expect(committed).toHaveLength(1);
    void flow.runtime.commands.execute('history.undo');
    await flow.settle();
    expect(graph()).toEqual(before);
  });

  it('are changed property by property, and null takes one away', async () => {
    const nodes: Node[] = [
      { id: 'a', position: { x: 0, y: 0 }, data: {}, style: { 'border-color': 'red', color: 'blue', padding: 4 } },
      { id: 'b', position: { x: 200, y: 0 }, data: {}, style: 'color: blue; position: relative' },
    ];
    const markerEnd = { type: 'arrow' } as const;
    const edges: Edge[] = [{ id: 'ab', source: 'a', target: 'b', markerEnd, style: { stroke: 'red' } }];
    const { result, node, edge } = await open({ nodes, edges });
    await result('graph_updateNodes', {
      nodes: [
        { id: 'a', style: { borderColor: 'green', color: null } },
        { id: 'b', style: { background: 'gold' } },
      ],
    });
    expect(node('a')?.style).toEqual({ borderColor: 'green', padding: 4 });
    // What the application has set itself stays, also what an agent could not have set.
    expect(node('b')?.style).toEqual({ color: 'blue', position: 'relative', background: 'gold' });
    await result('graph_updateEdges', { edges: [{ id: 'ab', markerEnd: null, style: null }] });
    expect(edge('ab')?.markerEnd).toBeUndefined();
    expect(edge('ab')?.style).toBeUndefined();
  });

  it('that are not harmless change nothing at all, and the agent hears where', async () => {
    const { call, graph, committed } = await open();
    const before = graph();
    const answer = await call('graph_patch', {
      add: { nodes: [{ id: 'n', style: { background: 'url(https://example.com/?a)' } }] },
      update: {
        nodes: [{ id: 'a', style: { position: 'fixed' } }],
        edges: [{ id: 'ab', markerEnd: { type: 'arrow', color: 'url(x)' } }],
      },
    });
    expect(answer).toMatchObject({ ok: false, error: { code: 'invalid-input' } });
    expect(issuesOf(answer).map(({ path }) => path)).toEqual([
      '/add/nodes/0/style/background',
      '/update/nodes/0/style/position',
      '/update/edges/0/markerEnd/color',
    ]);
    expect(issuesOf(await call('graph_updateNodes', { nodes: [{ id: 'a', class: 'x' }] }))).toHaveLength(1);
    expect(graph()).toEqual(before);
    expect(committed).toEqual([]);
  });

  it('are asked for before the user is, and only so many problems are told', async () => {
    const confirm = vi.fn(() => true);
    const { call } = await open({ confirm });
    const nodes = Array.from({ length: 50 }, () => ({ style: { position: 'fixed' } }));
    expect(issuesOf(await call('graph_patch', { add: { nodes }, remove: { nodes: ['a'] } }))).toHaveLength(20);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('stay the business of the application when it runs the command itself', async () => {
    const { flow, node } = await open();
    const style = { position: 'absolute' };
    const styled = { id: 'a', style };
    await flow.runtime.commands.execute('graph.updateNodes', { nodes: [styled] });
    expect(node('a')?.style).toEqual(style);
  });
});

describe('types', () => {
  it('are listed with what the kit and the application say about them', async () => {
    const { result, nodes, disconnect } = await open();
    const all = (await result('graph_getTypes')) as { nodes: { type: string; description?: string }[] };
    expect(all.nodes).toEqual([
      { type: 'default', description: expect.stringContaining('data.label') as string },
      { type: 'task', description: 'A step with an icon.', data: task },
    ]);
    // Drawn by the application: what the kit says would be wrong.
    nodes.set([{ type: 'default', custom: true }]);
    expect(await result('graph_getTypes')).toMatchObject({ nodes: [{ type: 'default' }, { type: 'task' }] });
    expect(((await result('graph_getTypes')) as typeof all).nodes[0]).toEqual({ type: 'default' });
    disconnect();
    expect(await result('graph_getTypes')).toMatchObject({ nodes: [{ type: 'task' }], edges: [] });
  });

  it('that nothing draws are refused, with the ones there are', async () => {
    const { call } = await open();
    const [issue] = issuesOf(await call('graph_addNodes', { nodes: [{ type: 'tsk' }] }));
    expect(issue).toEqual({
      path: '/nodes/0/type',
      message: 'is not a type of this diagram, which has "default", "task"',
    });
    expect(issuesOf(await call('graph_updateEdges', { edges: [{ id: 'ab', type: 'wavy' }] }))).toHaveLength(1);
    // Nobody is there to change: that is for the result to say.
    expect(await call('graph_updateNodes', { nodes: [{ id: 'gone', type: 'tsk' }] })).toMatchObject({
      error: { code: 'rejected' },
    });
  });

  it('name some of many', async () => {
    const { call } = await open(
      {},
      Array.from({ length: 60 }, (_, index) => `t${String(index)}`),
    );
    const [issue] = issuesOf(await call('graph_addNodes', { nodes: [{ type: 'x' }] }));
    expect(issue?.message).toMatch(/"t28" and others$/);
  });

  it('are not checked for an element the application made with one, or when nobody knows them', async () => {
    const nodes: Node[] = [{ id: 'a', type: 'mine', position: { x: 0, y: 0 }, data: {} }];
    const { call, disconnect } = await open({ nodes, edges: [] });
    expect(await call('graph_updateNodes', { nodes: [{ id: 'a', type: 'mine', width: 90 }] })).toMatchObject({
      ok: true,
    });
    disconnect();
    expect(await call('graph_addEdges', { edges: [{ source: 'a', target: 'a', type: 'any' }] })).toMatchObject({
      ok: true,
    });
  });

  it('say what the data holds: all of it for a new node, and what is named for a change', async () => {
    const { call, node } = await open();
    const paths = async (name: string, input: object) =>
      issuesOf(await call(name, { nodes: [input] })).map(({ path }) => path);
    expect(await paths('graph_addNodes', { type: 'task', data: { icon: 'moon' } })).toEqual([
      '/nodes/0/data/icon',
      '/nodes/0/data/label',
    ]);
    expect(await paths('graph_addNodes', { type: 'task' })).toEqual(['/nodes/0/data/label']);
    expect(await paths('graph_addNodes', { id: 't', type: 'task', data: { label: 'T', icon: 'star' } })).toEqual([]);
    expect(await paths('graph_updateNodes', { id: 't', data: { icon: 'bolt' } })).toEqual([]);
    expect(await paths('graph_updateNodes', { id: 't', data: { colour: 'red' } })).toEqual(['/nodes/0/data/colour']);
    expect(node('t')?.data).toEqual({ label: 'T', icon: 'bolt' });
    // The node has a label, so it can become a task; its id is all that is named besides.
    expect(await paths('graph_updateNodes', { id: 'a', type: 'task' })).toEqual([]);
  });
});

describe('an agent with full access', () => {
  it('writes what a developer writes, and undo takes it back', async () => {
    const { result, node, edge, flow } = await open({ access: 'full' });
    await result('graph_updateNodes', {
      nodes: [
        {
          id: 'a',
          class: 'card is-late',
          style: { backgroundImage: 'url(https://example.com/logo.svg)', transform: 'rotate(2deg)' },
          domAttributes: { title: 'A step' },
          draggable: false,
        },
      ],
    });
    expect(node('a')).toMatchObject({
      class: 'card is-late',
      style: { backgroundImage: 'url(https://example.com/logo.svg)', transform: 'rotate(2deg)' },
      domAttributes: { title: 'A step' },
      draggable: false,
    });
    const [first] = flow.runtime.edges.list();
    if (!first) throw new Error('The page has an edge.');
    await result('graph_updateEdges', { edges: [{ id: first.id, markerEnd: 'my-marker', class: 'hot' }] });
    expect(edge(first.id)).toMatchObject({ markerEnd: 'my-marker', class: 'hot' });
    await result('graph_updateNodes', { nodes: [{ id: 'a', class: null }] });
    expect(node('a')?.class).toBeUndefined();
    void flow.runtime.commands.execute('history.undo');
    await flow.settle();
    expect(node('a')?.class).toBe('card is-late');
  });

  it('still sends no code', async () => {
    const { call, graph } = await open({ access: 'full' });
    const before = graph();
    const answer = await call('graph_updateNodes', { nodes: [{ id: 'a', domAttributes: { onclick: 'alert(1)' } }] });
    expect(issuesOf(answer).map(({ path }) => path)).toEqual(['/nodes/0/domAttributes/onclick']);
    expect(graph()).toEqual(before);
  });

  it('asks the application before a person may do more, and not before they may do less', async () => {
    const asked: unknown[] = [];
    const confirm = ({ input }: { readonly input: unknown }) => {
      asked.push(input);
      return false;
    };
    const { call, result, node } = await open({ access: 'full', confirm });
    await result('graph_updateNodes', { nodes: [{ id: 'a', draggable: false }] });
    expect(asked).toEqual([]);
    const update = { nodes: [{ id: 'a', draggable: true }] };
    expect(await call('graph_updateNodes', update)).toMatchObject({ ok: false, error: { code: 'rejected' } });
    expect(await call('graph_patch', { update })).toMatchObject({ ok: false, error: { code: 'rejected' } });
    expect(asked).toEqual([update, { update }]);
    expect(node('a')?.draggable).toBe(false);
  });

  it.each([{}, { access: 'safe' } as const])('is not every agent: %j', async (options) => {
    const { call, tools } = await open(options);
    const paths = async (fields: object) =>
      issuesOf(await call('graph_updateNodes', { nodes: [{ id: 'a', ...fields }] })).map(({ path }) => path);
    expect(await paths({ class: 'card' })).toEqual(['/nodes/0/class']);
    expect(await paths({ draggable: true })).toEqual(['/nodes/0/draggable']);
    expect(await paths({ style: { background: 'url(x)' } })).toEqual(['/nodes/0/style/background']);
    expect(JSON.stringify(tools.tools())).not.toContain('domAttributes');
  });
});
