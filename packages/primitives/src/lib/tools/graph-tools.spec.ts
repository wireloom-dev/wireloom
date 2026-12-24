// What an agent reads and edits: `graph.*`, `selection.get`, `selection.set` and `viewport.get`.
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConnectionMode, Position, getEdgeId, validateInput, type Edge, type Node } from '@wireloom/kernel';
import {
  ID_FACTORY,
  NodesState,
  WlFlow,
  WlHandle,
  WlNodeView,
  WlPane,
  WlViewport,
  injectChangeInterceptor,
  provideFlowBehavior,
  provideWireloom,
  withDragModifiers,
  type FlowCommandMap,
  type SkippedElement,
} from '@wireloom/primitives';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Arrays } from '../api/flow-page.test-d';
import { openEditor, type Session, type Start } from './tools-page.test-d';

const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: id },
  ...more,
});
const edge = (source: string, target: string, more: Partial<Edge> = {}): Edge => ({
  id: `${source}${target}`,
  source,
  target,
  ...more,
});

type Page = FlowCommandMap['graph.find']['result'];
const idsOf = (list: readonly object[] = []) => list.map((element) => (element as { id: string }).id);
const skipped = (id: string, reason: string): SkippedElement => ({
  id,
  reason: expect.stringContaining(reason) as string,
});

/** Every result has to be what the tool says it returns. */
async function open(start?: Start): Promise<Session> {
  const session = await openEditor(start);
  return {
    ...session,
    result: async (name, input) => {
      const schema = session.tools.tools().find((tool) => tool.name === name)?.outputSchema;
      if (!schema) throw new Error(`${name} does not say what it returns.`);
      const result = await session.result(name, input);
      expect(validateInput(schema, result)).toEqual({ ok: true, value: result });
      return result;
    },
  };
}

describe('graph.describe', () => {
  it('is the description of the kernel, with its filters and pages', async () => {
    const { result } = await open();
    const all = await result('graph_describe');
    expect(all).toMatch(/3 nodes/);
    for (const id of ['a', 'b', 'c']) expect(all).toContain(id);
    const near = (await result('graph_describe', { rect: { x: 390, y: -10, width: 20, height: 20 } })) as string;
    expect(near).toContain('400,0');
    expect(near).not.toContain('200,0');
    for (const filter of [{ ids: ['c'] }, { search: 'C' }, { around: 'c' }]) {
      expect(await result('graph_describe', filter)).toBe(await result('graph_describe', { ids: ['c'] }));
    }
    const first = (await result('graph_describe', { limit: 1 })) as string;
    expect(first).toMatch(/cursor/i);
  });

  it('fits into 1,500 characters unless an agent asks for more', async () => {
    const nodes = Array.from({ length: 300 }, (_, index) => node(`n${index.toString()}`, index * 10, 0));
    const { result } = await open({ nodes, edges: [], canvas: false });
    const usual = (await result('graph_describe', { limit: 200 })) as string;
    expect(usual.length).toBeLessThanOrEqual(1500);
    const long = (await result('graph_describe', { limit: 200, maxLength: 6000 })) as string;
    expect(long.length).toBeGreaterThan(3000);
    expect(long.length).toBeLessThanOrEqual(6000);
  });
});

describe('graph.getNodes, graph.getEdges and graph.find', () => {
  const nodes = [
    node('a', 0, 0, { data: { label: 'Start', tags: [{ name: 'Alpha' }] } }),
    node('b', 200, 0, { type: 'step', data: { cost: 42 } }),
    node('c', 400, 0),
  ];
  const edges = [edge('a', 'b', { label: 'begins' }), edge('b', 'c', { type: 'wavy', data: { note: 'alpha' } })];

  it('find elements by id, type, text and connection', async () => {
    const { result } = await open({ nodes, edges });
    const find = async (query: object) => {
      const page = (await result('graph_find', query)) as Page;
      return [idsOf(page.nodes), idsOf(page.edges)];
    };
    expect(await find({})).toEqual([
      ['a', 'b', 'c'],
      ['ab', 'bc'],
    ]);
    expect(await find({ ids: ['c', 'ab', 'z'] })).toEqual([['c'], ['ab']]);
    expect(await find({ type: 'default' })).toEqual([['a', 'c'], ['ab']]);
    expect(await find({ type: 'step' })).toEqual([['b'], []]);
    expect(await find({ search: 'ALPHA' })).toEqual([['a'], ['bc']]);
    expect(await find({ search: '42' })).toEqual([['b'], []]);
    // A name of a field is no text of the diagram.
    expect(await find({ search: 'tags' })).toEqual([[], []]);
    expect(await find({ connectedTo: 'a' })).toEqual([['b'], ['ab']]);
    expect(await find({ connectedTo: 'b', type: 'wavy' })).toEqual([[], ['bc']]);
    expect(idsOf(((await result('graph_getNodes', { connectedTo: 'c' })) as Page).nodes)).toEqual(['b']);
    expect(idsOf(((await result('graph_getEdges', { search: 'begin' })) as Page).edges)).toEqual(['ab']);
    expect(await result('graph_getNodes', { ids: ['a'] })).toMatchObject({ nodes: [nodes[0]] });
  });

  it('come in pages, and the cursor leads through all of them', async () => {
    const many = Array.from({ length: 45 }, (_, index) => node(`n${index.toString()}`, index, 0));
    const { result } = await open({ nodes: many, edges: [edge('n0', 'n1')], canvas: false });
    const read = async (query: object) => {
      const seen: string[] = [];
      let cursor: string | undefined;
      let pages = 0;
      do {
        const page = (await result('graph_find', { ...query, ...(cursor && { cursor }) })) as Page;
        expect(JSON.stringify(page).length).toBeLessThanOrEqual(1500);
        seen.push(...idsOf(page.nodes), ...idsOf(page.edges));
        cursor = page.cursor;
        pages += 1;
      } while (cursor);
      expect(seen).toEqual([...idsOf(many), 'n0n1']);
      return pages;
    };
    expect(await read({ limit: 10 })).toBe(5);
    expect(await read({})).toBeGreaterThan(2);
  });

  it('refuse what is no cursor, and end after the last one', async () => {
    const { call, result } = await open({ nodes, edges });
    expect(await call('graph_find', { cursor: 'next' })).toMatchObject({ error: { code: 'rejected' } });
    expect(await result('graph_find', { cursor: '99' })).toEqual({ nodes: [], edges: [] });
  });

  it('leave out an element that is too large, and say how to get it', async () => {
    const large = node('large', 0, 0, { data: { text: 'x'.repeat(3000) } });
    const { result } = await open({ nodes: [large, node('b', 200, 0)], edges: [] });
    const page = (await result('graph_getNodes')) as Page;
    expect(page.nodes).toEqual([
      { id: 'large', omitted: expect.stringContaining('maxLength') as unknown },
      expect.objectContaining({ id: 'b' }),
    ]);
    expect(await result('graph_getNodes', { ids: ['large'], maxLength: 5000 })).toMatchObject({ nodes: [large] });
  });
});

describe('selection.get, viewport.get and selection.set', () => {
  it('tell what is selected and what is on the screen', async () => {
    const { result, flow } = await open();
    expect(await result('selection_get')).toEqual({ nodes: [], edges: [] });
    expect(await result('selection_set', { nodes: ['c', 'a', 'a'], edges: ['ab'] })).toEqual({
      nodes: ['c', 'a'],
      edges: ['ab'],
      skipped: [],
    });
    expect(await result('selection_get')).toEqual({ nodes: ['c', 'a'], edges: ['ab'] });
    await flow.runtime.viewport.setViewport({ x: -100, y: 50, zoom: 2 });
    expect(await result('viewport_get')).toEqual({
      x: -100,
      y: 50,
      zoom: 2,
      visible: { x: 50, y: -25, width: 400, height: 300 },
    });
  });

  it('name what cannot be selected, and keep the selection when nothing can', async () => {
    const start = { nodes: [node('a', 0, 0), node('b', 200, 0, { selectable: false })], edges: [] };
    const { result, call, flow } = await open(start);
    expect(await result('selection_set', { nodes: ['a', 'b', 'z'] })).toEqual({
      nodes: ['a'],
      edges: [],
      skipped: [skipped('b', 'cannot be selected'), skipped('z', 'no node with this id')],
    });
    expect(await call('selection_set', { nodes: ['b'], edges: ['z'] })).toMatchObject({ error: { code: 'rejected' } });
    expect(flow.runtime.selection.nodeIds()).toEqual(['a']);
    expect(await result('selection_set', {})).toEqual({ nodes: [], edges: [], skipped: [] });
    expect(flow.runtime.selection.nodeIds()).toEqual([]);
  });

  it('follow the switch for the whole flow, and an interceptor', async () => {
    const off = await open({ rules: { elementsSelectable: false } });
    expect(await off.call('selection_set', { nodes: ['a'] })).toMatchObject({ error: { code: 'rejected' } });
  });

  it('name what the application keeps from being selected', async () => {
    const keep = provideFlowBehavior(() => {
      injectChangeInterceptor((changes, next) => {
        next({ ...changes, nodeChanges: changes.nodeChanges.filter(({ type }) => type !== 'select') });
      });
    });
    const { result } = await open({ providers: keep });
    expect(await result('selection_set', { nodes: ['a'], edges: ['ab'] })).toEqual({
      nodes: [],
      edges: ['ab'],
      skipped: [skipped('a', 'did not accept')],
    });
  });
});

describe('graph.addNodes', () => {
  it('makes ids and names them, and keeps the ones it is given', async () => {
    const { result, flow } = await open();
    expect(await result('graph_addNodes', { nodes: [{}, { id: 'x', type: 'step', data: { n: 1 } }] })).toEqual({
      added: ['test-node-1', 'x'],
      skipped: [],
    });
    expect(flow.runtime.nodes.node('x')).toMatchObject({ type: 'step', data: { n: 1 } });
    expect(flow.runtime.nodes.node('test-node-1')).toMatchObject({ data: {} });
  });

  it('puts nodes without a position below the others, in rows, and never on one another', async () => {
    const { result, flow } = await open();
    await result('graph_addNodes', { nodes: Array.from({ length: 12 }, () => ({})) });
    await flow.settle();
    await result('graph_addNodes', { nodes: [{}, { position: { x: 0, y: 2000 } }, {}] });
    await flow.settle();
    const boxes = flow.nodes().map((each) => ({ ...each.position(), width: 150, height: 40 }));
    expect(boxes).toHaveLength(18);
    for (const [index, one] of boxes.entries()) {
      for (const other of boxes.slice(index + 1)) {
        const apart =
          one.x + one.width <= other.x ||
          other.x + other.width <= one.x ||
          one.y + one.height <= other.y ||
          other.y + other.height <= one.y;
        expect(apart).toBe(true);
      }
    }
    expect(boxes[3]).toMatchObject({ x: 0, y: 80 });
  });

  it('counts when the application has no id factory', async () => {
    const providers = [{ provide: ID_FACTORY, useValue: () => undefined }];
    const { result } = await open({ nodes: [node('a', 0, 0), node('node-3', 200, 0)], edges: [], providers });
    expect(await result('graph_addNodes', { nodes: [{}, { id: 'node-4' }, {}] })).toMatchObject({
      added: ['node-5', 'node-4', 'node-6'],
    });
    expect(await result('graph_addEdges', { edges: [{ source: 'a', target: 'node-4' }] })).toMatchObject({
      added: [getEdgeId({ source: 'a', target: 'node-4', sourceHandle: null, targetHandle: null })],
    });
  });

  it('starts at the origin of an empty diagram', async () => {
    const { result, flow } = await open({ nodes: [], edges: [] });
    await result('graph_addNodes', { nodes: [{}] });
    expect(flow.nodes()[0]?.position()).toEqual({ x: 0, y: 0 });
  });

  it('puts children into their parent, whatever the order', async () => {
    const { result, flow } = await open();
    const nodes = [
      { id: 'child', parentId: 'parent' },
      { id: 'parent', width: 500, height: 300 },
      { id: 'orphan', parentId: 'nobody' },
      { id: 'second', parentId: 'parent' },
    ];
    expect(await result('graph_addNodes', { nodes })).toEqual({
      added: ['parent', 'child', 'second'],
      skipped: [skipped('orphan', '"nobody"')],
    });
    expect(flow.node('child').position()).toEqual({ x: 0, y: 0 });
    expect(flow.node('second').position().x).toBeGreaterThan(150);
  });

  it('adds no id twice', async () => {
    const { result, call } = await open();
    expect(await result('graph_addNodes', { nodes: [{ id: 'x' }, { id: 'x' }, { id: 'a' }] })).toEqual({
      added: ['x'],
      skipped: [skipped('x', 'already'), skipped('a', 'already')],
    });
    expect(await call('graph_addNodes', { nodes: [{ id: 'a' }] })).toMatchObject({ error: { code: 'rejected' } });
  });

  it.each([
    'draggable',
    'deletable',
    'connectable',
    'selectable',
    'extent',
    'style',
    'class',
    'domAttributes',
    'selected',
  ])('does not let an agent say `%s`', async (field) => {
    const { call } = await open();
    for (const tool of ['graph_addNodes', 'graph_updateNodes']) {
      const answer = await call(tool, { nodes: [{ id: 'x', [field]: true }] });
      expect(answer).toMatchObject({ error: { code: 'invalid-input' } });
    }
  });
});

describe('graph.moveNodes', () => {
  it('keeps to the flags, the area, the grid and the modifiers of a drag', async () => {
    const nodes = [
      node('a', 0, 0),
      node('fixed', 200, 0, { draggable: false }),
      node('parent', 0, 200, { width: 300, height: 200 }),
      node('child', 10, 10, { parentId: 'parent', extent: 'parent' }),
    ];
    const { result, call, flow } = await open({
      nodes,
      edges: [],
      rules: {
        nodeExtent: [
          [-100, -100],
          [1000, 1000],
        ],
      },
    });
    const move = (id: string, x: number, y: number) => ({ nodes: [{ id, x, y }] });
    expect(
      await result('graph_moveNodes', { nodes: [...move('a', 5000, 7).nodes, ...move('fixed', 1, 1).nodes] }),
    ).toEqual({
      moved: ['a'],
      skipped: [skipped('fixed', 'cannot be moved')],
    });
    expect(flow.node('a').position()).toEqual({ x: 850, y: 7 });
    expect(await call('graph_moveNodes', move('a', 9000, 7))).toMatchObject({ error: { code: 'rejected' } });
    // From its parent, as the document has it.
    await result('graph_moveNodes', move('child', 1000, 20));
    expect(flow.node('child').position()).toEqual({ x: 150, y: 20 });
    expect(await call('graph_moveNodes', move('z', 0, 0))).toMatchObject({ error: { code: 'rejected' } });
    expect(await call('graph_moveNodes', move('parent', 0, 200))).toMatchObject({
      error: { issues: [{ message: expect.stringContaining('like this already') as unknown }] },
    });
  });

  it('snaps to the grid, and moves nothing when nodes are locked', async () => {
    const { result, call, flow, editor } = await open({ rules: { snapToGrid: true } });
    await result('graph_moveNodes', { nodes: [{ id: 'a', x: 61, y: 130 }] });
    expect(flow.node('a').position()).toEqual({ x: 50, y: 150 });
    editor.rules.set({ nodesDraggable: false });
    await flow.settle();
    expect(await call('graph_moveNodes', { nodes: [{ id: 'a', x: 0, y: 0 }] })).toMatchObject({ ok: false });
  });

  it('runs the modifiers of a drag', async () => {
    // Asked in the injection context of the flow, as during a drag.
    const onlyDown = withDragModifiers((positions, { startPositions }) => {
      const { ids } = inject(NodesState);
      return new Map(
        [...positions].flatMap(([id, { y }]) =>
          ids().includes(id) ? [[id, { x: startPositions.get(id)?.x ?? 0, y }] as const] : [],
        ),
      );
    });
    const { result, flow } = await open({ providers: onlyDown.providers });
    await result('graph_moveNodes', { nodes: [{ id: 'a', x: 50, y: 50 }] });
    expect(flow.node('a').position()).toEqual({ x: 0, y: 50 });
  });
});

describe('graph.updateNodes and graph.updateEdges', () => {
  it('change what is named and keep the rest', async () => {
    const { result, flow } = await open({
      nodes: [node('a', 0, 0, { data: { label: 'A', cost: { value: 1 } }, draggable: false })],
      edges: [edge('a', 'a')],
    });
    expect(
      await result('graph_updateNodes', { nodes: [{ id: 'a', type: 'step', data: { cost: { value: 2 } } }] }),
    ).toEqual({ updated: ['a'], skipped: [] });
    expect(flow.runtime.nodes.node('a')).toMatchObject({ type: 'step', data: { label: 'A', cost: { value: 2 } } });
    // One part of it is done, and the other is not.
    const both = { id: 'a', data: { label: 'B' }, position: { x: 5, y: 5 } };
    expect(await result('graph_updateNodes', { nodes: [both] })).toEqual({
      updated: ['a'],
      skipped: [skipped('a', 'cannot be moved')],
    });
    expect(
      await result('graph_updateEdges', { edges: [{ id: 'aa', label: 'L', data: { w: [1] } }, { id: 'z' }] }),
    ).toEqual({ updated: ['aa'], skipped: [skipped('z', 'no edge with this id')] });
    expect(flow.runtime.edges.edge('aa')).toMatchObject({ label: 'L', data: { w: [1] } });
  });

  it('are taken back as a whole when code of the application fails in between', async () => {
    const broken = withDragModifiers(() => {
      throw new Error('broken');
    });
    const { call, graph, committed, flow } = await open({ providers: broken.providers });
    const before = graph();
    const nodes = [{ id: 'a', data: { label: 'changed' }, position: { x: 5, y: 5 } }];
    expect(await call('graph_updateNodes', { nodes })).toMatchObject({ error: { code: 'failed' } });
    expect(() => flow.runtime.commands.execute('graph.updateNodes', { nodes })).toThrow('broken');
    expect(graph()).toEqual(before);
    expect(committed).toEqual([]);
  });

  it('say when there is nothing to do', async () => {
    const { call } = await open();
    const same = { code: 'rejected', issues: [{ message: expect.stringContaining('like this already') as unknown }] };
    const nodes = [{ id: 'a', data: { label: 'a' }, position: { x: 0, y: 0 } }];
    expect(await call('graph_updateNodes', { nodes })).toMatchObject({ error: same });
    expect(await call('graph_updateEdges', { edges: [{ id: 'ab' }] })).toMatchObject({ error: same });
    expect(await call('graph_updateNodes', { nodes: [{ id: 'z', hidden: true }] })).toMatchObject({
      error: { code: 'rejected' },
    });
  });
});

describe('graph.addEdges', () => {
  it('makes the edge a drag from handle to handle makes', async () => {
    const byHand = await open();
    await byHand.flow.connect({ source: 'b', target: 'c' });
    const made = byHand.flow.runtime.edges.list().at(-1);
    byHand.fixture.destroy();
    TestBed.resetTestingModule();
    const { result, flow } = await open();
    expect(await result('graph_addEdges', { edges: [{ source: 'b', target: 'c' }] })).toEqual({
      added: ['test-edge-1'],
      skipped: [],
    });
    expect(flow.runtime.edges.list().at(-1)).toEqual(made);
  });

  it('says what is wrong with an end', async () => {
    const nodes = [node('a', 0, 0), node('b', 200, 0, { connectable: false }), node('c', 400, 0)];
    const { result } = await open({ nodes, edges: [] });
    const edges = [
      { id: '1', source: 'a', target: 'z' },
      { id: '2', source: 'b', target: 'a' },
      { id: '3', source: 'a', target: 'c', sourceHandle: 'left' },
      { id: '4', source: 'a', target: 'c', label: 'L' },
      { source: 'a', target: 'c' },
      { id: '4', source: 'c', target: 'a' },
    ];
    expect(await result('graph_addEdges', { edges })).toEqual({
      added: ['4'],
      skipped: [
        skipped('1', 'no node "z"'),
        skipped('2', '"b" cannot be connected'),
        skipped('3', 'no source handle "left". It has one without an id'),
        skipped('test-edge-1', 'already'),
        skipped('4', 'Another edge has this id'),
      ],
    });
  });

  it('knows the handles of a node that is not on the screen from its last size', async () => {
    const handles = [
      { id: 'in', type: 'target' as const, position: Position.Left, x: 0, y: 0 },
      { id: 'out', type: 'source' as const, position: Position.Right, x: 9, y: 0 },
    ];
    const nodes = [node('a', 0, 0, { handles, width: 10, height: 10 }), node('b', 200, 0)];
    const { result, flow, editor } = await open({ nodes, edges: [], canvas: false });
    const edges = [
      { id: '1', source: 'a', target: 'b', targetHandle: 'any' },
      { id: '2', source: 'a', target: 'b', sourceHandle: 'in' },
    ];
    expect(await result('graph_addEdges', { edges })).toEqual({
      added: ['1'],
      skipped: [skipped('2', 'It has "out"')],
    });
    expect(flow.runtime.edges.edge('1')).toMatchObject({ sourceHandle: 'out', targetHandle: 'any' });
    editor.rules.set({ connectionMode: ConnectionMode.Loose });
    await flow.settle();
    expect(await result('graph_addEdges', { edges: [edges[1]] })).toMatchObject({ added: ['2'] });
  });

  it('runs the guards as a gesture does: refuse, let through, change the ends, make the edge', async () => {
    const asked: unknown[] = [];
    const { result } = await open({
      rules: {
        isValidConnection: ({ target }) => target !== 'a',
        beforeConnect: async (connection) => {
          asked.push([connection.source, connection.target]);
          await Promise.resolve();
          if (connection.source === 'a') return { ...connection, id: 'made', data: { by: 'guard' } };
          return connection.source === 'c' ? false : true;
        },
      },
    });
    const edges = [
      { source: 'b', target: 'a' },
      { id: 'mine', source: 'b', target: 'c' },
      { id: 'other', source: 'a', target: 'c' },
      { id: 'no', source: 'c', target: 'b' },
    ];
    expect(await result('graph_addEdges', { edges })).toEqual({
      added: ['mine', 'made'],
      skipped: [skipped('b>a', 'does not allow'), skipped('no', 'does not allow')],
    });
    expect(asked).toEqual([
      ['b', 'c'],
      ['a', 'c'],
      ['c', 'b'],
    ]);
  });

  it('takes the handles on the screen, with their flags and their own check', async () => {
    @Component({
      imports: [Arrays, WlFlow, WlHandle, WlNodeView, WlPane, WlViewport],
      template: `
        <div wlFlow appArrays [nodes]="nodes" [edges]="[]">
          <div wlPane>
            <div wlViewport>
              @for (node of nodes; track node.id) {
                <section wlNodeView [id]="node.id">
                  <i wlHandle type="target" position="left" id="in"></i>
                  <i wlHandle type="target" position="left" id="closed" [connectableEnd]="false"></i>
                  <i wlHandle type="source" position="right" id="yes"></i>
                  <i wlHandle type="source" position="right" id="no" [isValidConnection]="never"></i>
                </section>
              }
            </div>
          </div>
        </div>
      `,
    })
    class Ports {
      protected readonly nodes = [node('a', 0, 0), node('b', 200, 0)];
      protected readonly never = () => false;
    }
    TestBed.configureTestingModule({ providers: [provideWireloomTesting(), provideWireloom(withAgentTools())] });
    const flow = FlowHarness.find(TestBed.createComponent(Ports));
    await flow.settle();
    const add = async (sourceHandle: string | null, targetHandle?: string) => {
      const edges = [{ id: `${String(sourceHandle)}-${String(targetHandle)}`, source: 'a', target: 'b', sourceHandle }];
      const input = { edges: edges.map((each) => ({ ...each, ...(targetHandle && { targetHandle }) })) };
      const answer = await flow.runtime.tools.call('graph_addEdges', input);
      return answer.ok ? answer.result : answer.error.issues?.[0]?.message;
    };
    expect(await add('no')).toContain('does not allow');
    expect(await add('yes', 'closed')).toContain('target handle of the node "b" cannot be connected');
    expect(await add('yes', 'other')).toContain('It has "in", "closed".');
    // Without a name it is the first one.
    expect(await add(null)).toEqual({ added: ['null-undefined'], skipped: [] });
    expect(flow.runtime.edges.edge('null-undefined')).toMatchObject({ sourceHandle: 'yes', targetHandle: 'in' });
  });

  it('says so when a node has no handle of the kind', async () => {
    const handles = [{ type: 'target' as const, position: Position.Left, x: 0, y: 0 }];
    const nodes = [node('a', 0, 0, { handles, width: 10, height: 10 }), node('b', 200, 0)];
    const { call } = await open({ nodes, edges: [], canvas: false });
    expect(await call('graph_addEdges', { edges: [{ source: 'a', target: 'b' }] })).toMatchObject({
      error: { issues: [{ message: expect.stringContaining('"a" has no source handle.') as unknown }] },
    });
  });

  it('follows the switch for the whole flow', async () => {
    const { call } = await open({ rules: { nodesConnectable: false } });
    const answer = await call('graph_addEdges', { edges: [{ source: 'b', target: 'c' }] });
    expect(answer).toMatchObject({ error: { code: 'rejected' } });
  });
});

describe('graph.remove', () => {
  it('takes the edges and children with it, and tells the outputs, as the delete key does', async () => {
    const nodes = [node('a', 0, 0), node('b', 200, 0), node('child', 10, 10, { parentId: 'a' }), node('c', 400, 0)];
    const { result, editor, committed } = await open({ nodes, edges: [edge('a', 'b'), edge('b', 'c')] });
    expect(await result('graph_remove', { nodes: ['a'] })).toEqual({
      nodes: ['a', 'child'],
      edges: ['ab'],
      skipped: [],
    });
    expect(editor.told).toEqual([
      ['edgesDelete', 1],
      ['nodesDelete', 2],
    ]);
    expect(committed).toHaveLength(1);
  });

  it('leaves what cannot be deleted, and what the guard keeps', async () => {
    const nodes = [node('a', 0, 0), node('b', 200, 0, { deletable: false }), node('c', 400, 0)];
    const { result } = await open({
      nodes,
      edges: [edge('a', 'c')],
      rules: { beforeDelete: ({ nodes: all, edges }) => ({ nodes: all.filter(({ id }) => id !== 'c'), edges }) },
    });
    expect(await result('graph_remove', { nodes: ['a', 'b', 'c', 'z'], edges: ['ac', 'y'] })).toEqual({
      nodes: ['a'],
      edges: ['ac'],
      skipped: [
        skipped('b', 'cannot be deleted'),
        skipped('c', 'does not allow'),
        skipped('z', 'no node'),
        skipped('y', 'no edge'),
      ],
    });
  });

  it('with nothing to delete does nothing', async () => {
    const { result, committed } = await open();
    expect(await result('graph_remove')).toEqual({ nodes: [], edges: [], skipped: [] });
    expect(committed).toEqual([]);
  });
});

describe('graph.patch', () => {
  it('lets the guards see the nodes it adds, and nobody else before it is done', async () => {
    const seen: unknown[] = [];
    const current: { session?: Session } = {};
    const session = await open({
      rules: {
        isValidConnection: ({ target }) => {
          const { nodes, edges } = current.session?.flow.runtime ?? {};
          seen.push([nodes?.node(target)?.type, nodes?.node('a'), edges?.ids()]);
          return true;
        },
      },
    });
    current.session = session;
    const { result, committed, editor } = session;
    const patch = {
      add: { nodes: [{ id: 'x', type: 'step' }], edges: [{ source: 'c', target: 'x' }] },
      remove: { nodes: ['a'] },
    };
    expect(await result('graph_patch', patch)).toEqual({
      added: ['x', 'test-edge-1'],
      updated: [],
      removed: ['a', 'ab'],
      skipped: [],
    });
    expect(seen).toEqual([['step', undefined, []]]);
    expect(committed).toHaveLength(1);
    expect(editor.edgeChanges).toHaveLength(1);
  });

  it('skips an edge whose node went away while the application was asked', async () => {
    const answers: ((yes: boolean) => void)[] = [];
    const { result, flow } = await open({
      rules: { beforeConnect: () => new Promise((resolve) => answers.push(resolve)) },
    });
    const waiting = result('graph_patch', {
      add: { nodes: [{ id: 'x' }], edges: [{ id: 'e', source: 'x', target: 'c' }] },
    });
    await flow.settle();
    flow.runtime.transactions.commit({ nodeChanges: [{ id: 'c', type: 'remove' }] });
    answers[0]?.(true);
    expect(await waiting).toMatchObject({ added: ['x'], skipped: [skipped('e', 'no node "c"')] });
  });

  it('names what an interceptor took out', async () => {
    const guard = provideFlowBehavior(() => {
      injectChangeInterceptor((changes, next) => {
        next({ ...changes, nodeChanges: changes.nodeChanges.filter(({ id }) => id !== 'x') });
      });
    });
    const { result } = await open({ providers: guard });
    expect(await result('graph_patch', { add: { nodes: [{ id: 'x' }, { id: 'y' }] } })).toMatchObject({
      added: ['y'],
      skipped: [skipped('x', 'did not accept')],
    });
  });

  it('does nothing with an empty patch', async () => {
    const { result, committed } = await open();
    expect(await result('graph_patch')).toEqual({ added: [], updated: [], removed: [], skipped: [] });
    expect(committed).toEqual([]);
  });
});

describe('the commands without an agent', () => {
  it('are commands like others, and join the transaction around them', async () => {
    const { flow, committed } = await open();
    const { commands, transactions } = flow.runtime;
    const added = commands.execute('graph.addNodes', { nodes: [node('x', 0, 99)] });
    expect(await added).toEqual({ added: ['x'], skipped: [] });
    expect(committed.at(-1)?.meta).toEqual({ origin: 'api', label: 'graph.addNodes' });
    const both = transactions.transact(
      () =>
        Promise.all([
          Promise.resolve(commands.execute('graph.moveNodes', { nodes: [{ id: 'a', x: 5, y: 5 }] })),
          Promise.resolve(commands.execute('graph.remove', { nodes: ['b'] })),
        ]),
      { origin: 'user' },
    );
    expect(await both).toMatchObject([{ moved: ['a'] }, { nodes: ['b'], edges: ['ab'] }]);
    expect(committed.map(({ meta }) => meta.origin)).toEqual(['api', 'user']);
  });
});

describe('what the application keeps to itself', () => {
  const secret = 'top-secret-42';
  const nodes = [
    node('a', 0, 0, { data: { label: 'A', secret } }),
    node('b', 200, 0, { data: { label: 'B', secret } }),
    node('c', 400, 0),
  ];
  const project: Start['project'] = {
    node: ({ data: { label }, ...rest }) => ({ ...rest, data: { label } }),
    edge: ({ id, source, target }) => ({ id, source, target }),
  };

  it('is in no result of any tool', async () => {
    const { tools, call, names, flow } = await open({
      nodes,
      edges: [edge('a', 'b', { label: secret, data: { secret } })],
      project,
    });
    const ab = { nodes: ['a'], edges: ['ab'] };
    const inputs: Record<string, unknown> = {
      flow_setInteractive: { interactive: true },
      viewport_zoomTo: { zoom: 1 },
      viewport_panBy: { x: 1, y: 1 },
      selection_set: ab,
      selection_move: { x: 1, y: 1 },
      graph_addNodes: { nodes: [{ id: 'n' }] },
      graph_addEdges: { edges: [{ source: 'b', target: 'c' }] },
      graph_updateNodes: { nodes: [{ id: 'a', data: { label: 'AA' } }] },
      graph_updateEdges: { edges: [{ id: 'ab', animated: true }] },
      graph_moveNodes: { nodes: [{ id: 'a', x: 77, y: 7 }] },
      graph_remove: { nodes: ['n'] },
      graph_patch: { remove: { nodes: ['c'] } },
    };
    await call('selection_set', ab);
    const all = tools.tools().map(({ name }) => name);
    // Last, because it leaves nothing to read.
    const order = [...all.filter((name) => name !== 'selection_delete'), 'selection_delete'];
    for (const name of order) {
      if (name === 'selection_delete' || name === 'selection_move') await call('selection_set', ab);
      if (!names().includes(name)) continue;
      const answer = await call(name, inputs[name]);
      expect(answer, name).toMatchObject({ ok: true });
      expect(JSON.stringify(answer), name).not.toContain(secret);
    }
    // Nobody makes a connection, or this would be all of them.
    const known = flow.runtime.commands.list().flatMap(({ id, tool }) => (tool ? [id.replace('.', '_')] : []));
    expect([...all, 'connection_cancel'].sort()).toEqual(known.sort());
  });

  it('cannot be found out by a search either', async () => {
    const { result } = await open({ nodes, edges: [edge('a', 'b', { label: secret })], project });
    expect(await result('graph_find', { search: secret })).toEqual({ nodes: [], edges: [] });
    expect(await result('graph_describe', { search: secret })).not.toContain('"A"');
  });

  it('may be the type, and a hidden type matches no filter', async () => {
    const typed = [node('a', 0, 0, { type: 'spy' }), node('b', 200, 0)];
    const { result } = await open({
      nodes: typed,
      edges: [],
      project: { node: ({ id, position, data }) => ({ id, position, data }) },
    });
    expect(idsOf(((await result('graph_getNodes', { type: 'spy' })) as Page).nodes)).toEqual([]);
    expect(idsOf(((await result('graph_getNodes', { type: 'default' })) as Page).nodes)).toEqual(['b']);
  });

  it('is no reason to return something that is not plain data', async () => {
    const { call, result } = await open({
      nodes: [node('a', 0, 0, { data: { label: 'A', run: () => 1, element: document.body } })],
      edges: [],
    });
    expect(await result('graph_getNodes')).toMatchObject({ nodes: [{ data: { label: 'A' } }] });
    const leaking = await call('graph_getNodes', { ids: ['a'] });
    expect(JSON.stringify(leaking)).not.toContain('run');
  });
});
