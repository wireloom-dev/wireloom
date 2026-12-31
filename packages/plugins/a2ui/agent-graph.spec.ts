import { defaultLimits, readGraph, readSelection, type AgentGraph, type AgentGraphRules } from './agent-graph';

const rules: AgentGraphRules = { nodeTypes: ['task'], edgeTypes: ['pulse'], limits: defaultLimits };
const read = (nodes: unknown, edges: unknown = [], positions?: unknown, before?: AgentGraph) =>
  readGraph({ nodes, edges, positions }, rules, before);
const abc = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('readGraph', () => {
  it('takes lists, and objects by id', () => {
    const list = read(
      [
        { id: 'a', label: 'A', x: 1, y: 2 },
        { id: 'b', type: 'task', width: 90, data: { due: 'today' } },
      ],
      [{ id: 'ab', source: 'a', target: 'b', label: 7, animated: true }],
    );
    expect([...list.nodes.values()]).toEqual([
      { id: 'a', label: 'A', position: { x: 1, y: 2 } },
      { id: 'b', type: 'task', width: 90, data: { due: 'today' } },
    ]);
    expect([...list.edges.values()]).toEqual([{ id: 'ab', source: 'a', target: 'b', label: '7', animated: true }]);
    expect(list.dropped).toBeUndefined();

    const byId = read(
      { a: { label: 'A', x: 1, y: 2 }, b: { type: 'task', width: 90, data: { due: 'today' } } },
      { ab: { source: 'a', target: 'b', label: 7, animated: true } },
    );
    expect(byId).toEqual(list);
  });

  it.each([undefined, null, 'nodes', 7, true, [], {}])('shows nothing for %j', (nodes) => {
    expect(read(nodes)).toEqual({ nodes: new Map(), edges: new Map() });
  });

  it('skips the hole that a removed item leaves', () => {
    expect([...read([{ id: 'a' }, undefined, null, { id: 'b' }]).nodes.keys()]).toEqual(['a', 'b']);
  });

  it('draws the default node for a type nobody has registered, and the default edge', () => {
    const graph = read(
      [
        { id: 'a', type: '<b>' },
        { id: 'b', type: 'constructor' },
        { id: 'c', type: 'wl-a2ui-slot' },
      ],
      [
        { id: '1', source: 'a', target: 'b', type: 'toString' },
        { id: '2', source: 'a', target: 'c', type: 'step' },
        { id: '3', source: 'b', target: 'c', type: 'pulse' },
      ],
    );
    expect([...graph.nodes.values()].map(({ type }) => type)).toEqual([undefined, undefined, undefined]);
    expect([...graph.edges.values()].map(({ type }) => type)).toEqual([undefined, 'step', 'pulse']);
  });

  it('keeps a list in the looks as a list, and leaves out one with a mistake inside', () => {
    const ends = { source: 'a', target: 'b' };
    const { edges, dropped } = read(abc, [
      { id: 'good', ...ends, labelBgPadding: [8, 4], pathOptions: { offset: 30, points: [{ x: 1, y: 2 }] } },
      { id: 'bad', ...ends, labelBgPadding: [8, 'x'], pathOptions: { offset: 30, points: [{ x: 1 }] } },
    ]);
    expect(edges.get('good')).toMatchObject({
      labelBgPadding: [8, 4],
      pathOptions: { offset: 30, points: [{ x: 1, y: 2 }] },
    });
    expect(edges.get('bad')).toEqual({ id: 'bad', ...ends });
    expect(dropped).toContain('labelBgPadding/1');
  });

  it('takes every field from an agent the application trusts, and no code', () => {
    const nodes = [
      {
        id: 'a',
        class: 'card',
        draggable: false,
        style: { background: 'url(https://example.com/a.png)' },
        domAttributes: { title: 'A', onclick: 'alert(1)' },
        handles: [{ type: 'source', position: 'right', x: 'far', y: 0 }],
      },
    ];
    const full = readGraph({ nodes, edges: [] }, { ...rules, access: 'full' });
    expect(full.nodes.get('a')).toEqual({
      id: 'a',
      class: 'card',
      draggable: false,
      style: { background: 'url(https://example.com/a.png)' },
      domAttributes: { title: 'A' },
    });
    expect(full.dropped).toContain('domAttributes/onclick');
    expect(read(nodes).nodes.get('a')).toEqual({ id: 'a', style: {} });
  });

  it('leaves out what is wrong, and says all of it once', () => {
    const graph = read(
      [{ id: 'a' }, { label: 'no id' }, { id: 'a' }, 'text', { id: 'far', x: 1e9, y: 0 }],
      [
        { source: 'a', target: 'gone' },
        { source: 'nobody', target: 'gone' },
        { id: 'e', source: 'a', target: 'a' },
        { id: 'e', source: 'a', target: 'a' },
        { source: 'a' },
      ],
    );
    expect([...graph.nodes.keys()]).toEqual(['a']);
    expect([...graph.edges.keys()]).toEqual(['e']);
    expect(graph.dropped).toMatch(/^Left out of the diagram: \/nodes\/1: /);
    expect(graph.dropped).toContain('/nodes/2: there is another node with this id');
    expect(graph.dropped).toContain('and 3 more.');
  });

  it('takes looks, and leaves out only the part that is wrong', () => {
    const graph = read(
      [
        { id: 'a', style: { background: 'gold', color: null }, sourcePosition: 'right', targetPosition: 'left' },
        { id: 'b', style: { background: 'url(https://example.com/?a)', color: 'red' } },
        { id: 'c', style: 'color: red' },
      ],
      [
        { id: '1', source: 'a', target: 'b', style: { stroke: 'teal' }, markerEnd: { type: 'arrow', color: 'teal' } },
        { id: '2', source: 'a', target: 'c', markerEnd: null, markerStart: null },
        { id: '3', source: 'b', target: 'c', markerEnd: { type: 'arrow', color: 'url(x)' } },
      ],
    );
    expect([...graph.nodes.values()]).toEqual([
      { id: 'a', style: { background: 'gold' }, sourcePosition: 'right', targetPosition: 'left' },
      { id: 'b', style: { color: 'red' } },
      { id: 'c' },
    ]);
    expect([...graph.edges.values()]).toEqual([
      { id: '1', source: 'a', target: 'b', style: { stroke: 'teal' }, markerEnd: { type: 'arrow', color: 'teal' } },
      { id: '2', source: 'a', target: 'c', markerEnd: null },
      { id: '3', source: 'b', target: 'c' },
    ]);
    expect(graph.dropped).toContain('must not use url()');
  });

  it('names the nodes an edge misses', () => {
    expect(read(abc, [{ source: 'a', target: 'x' }]).dropped).toBe(
      'Left out of the diagram: /edges/0: there is no node "x".',
    );
    expect(read(abc, { e: { source: 'x', target: 'y' } }).dropped).toBe(
      'Left out of the diagram: /edges/e: there is no node "x" and "y".',
    );
    expect(
      read(abc, [
        { id: 'e', source: 'a', target: 'b' },
        { id: 'e', source: 'b', target: 'c' },
      ]).dropped,
    ).toContain('there is another edge with this id');
  });

  it('refuses more than the limit, and does not look through it', () => {
    const few: AgentGraphRules = { ...rules, limits: { nodes: 2, edges: 1 } };
    const nodes = Array.from({ length: 3 }, (_, index) => ({
      get id(): string {
        throw new Error(`read ${String(index)}`);
      },
    }));
    expect(readGraph({ nodes, edges: [] }, few)).toEqual({
      nodes: new Map(),
      edges: new Map(),
      refused: 'The diagram has more than 2 nodes and is not shown. Send fewer.',
    });
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'a' },
    ];
    expect(readGraph({ nodes: abc.slice(0, 2), edges }, few).refused).toBe(
      'The diagram has more than 1 edges and is not shown. Send fewer.',
    );
  });

  it('takes no name that is part of every object', () => {
    const hostile: unknown = JSON.parse(
      '[{"id":"a","__proto__":{"polluted":1}},{"id":"b","data":{"constructor":{"x":1}}},{"id":"c"}]',
    );
    const graph = read(hostile);
    expect([...graph.nodes.keys()]).toEqual(['c']);
    expect(Reflect.get({}, 'polluted')).toBeUndefined();
  });

  it('cuts a long label, between two characters', () => {
    const [node] = read([{ id: 'a', label: `${'x'.repeat(499)}😀 and more` }]).nodes.values();
    expect(node?.label).toBe(`${'x'.repeat(499)}…`);
  });

  it('names an edge without an id after its ends', () => {
    const edge = { source: 'a', target: 'b' };
    const ids = (edges: unknown) => [...read(abc, edges).edges.keys()];
    expect(ids([edge, edge, { source: 'b', target: 'a' }])).toEqual([
      '["a",null,"b",null]',
      '["a",null,"b",null] 2',
      '["b",null,"a",null]',
    ]);
    // It is the same edge when another one goes before it.
    expect(ids([{ source: 'b', target: 'a' }, edge])[1]).toBe(ids([edge])[0]);
  });

  it('takes a handle only for a node of the application', () => {
    const nodes = [{ id: 'a', type: 'task' }, { id: 'b' }, { id: 'c', type: 'task', slot: 'card' }];
    const graph = read(nodes, [
      { id: '1', source: 'a', target: 'b', sourceHandle: 'yes', targetHandle: 'left' },
      { id: '2', source: 'c', target: 'a', sourceHandle: 'yes', targetHandle: '' },
    ]);
    expect([...graph.edges.values()]).toEqual([
      { id: '1', source: 'a', target: 'b', sourceHandle: 'yes' },
      { id: '2', source: 'c', target: 'a' },
    ]);
  });

  it('puts the places before the ones of the nodes', () => {
    const graph = read([{ id: 'a', x: 1, y: 1 }, { id: 'b', x: 5 }, { id: 'c' }], [], {
      a: { x: 10, y: 20, z: 1 },
      b: { x: '1', y: 2 },
      gone: { x: 1, y: 1 },
    });
    expect([...graph.nodes.values()].map(({ position }) => position)).toEqual([{ x: 10, y: 20 }, undefined, undefined]);
  });

  it('gives back the same objects for what has not changed, and keeps nothing of the input', () => {
    const nodes = [
      { id: 'a', data: { list: [1] } },
      { id: 'b', label: 'B' },
    ];
    const before = read(nodes, [{ source: 'a', target: 'b' }]);
    // As the data model does it: in place.
    nodes[1] = { id: 'b', label: 'New' };
    nodes[0]?.data?.list.push(2);
    expect(before.nodes.get('a')?.data).toEqual({ list: [1] });
    nodes[0]?.data?.list.pop();
    const after = read(nodes, [{ source: 'a', target: 'b' }], undefined, before);
    expect(after.nodes.get('a')).toBe(before.nodes.get('a'));
    expect(after.nodes.get('b')).toEqual({ id: 'b', label: 'New' });
    expect([...after.edges.values()][0]).toBe([...before.edges.values()][0]);
  });
});

describe('readSelection', () => {
  it('reads ids', () => {
    expect(readSelection(['a', 1, 'b', null])).toEqual(new Set(['a', 'b']));
    expect(readSelection('a')).toEqual(new Set(['a']));
    expect(readSelection([])).toEqual(new Set());
  });

  it('tells an empty selection from none', () => {
    expect(readSelection(undefined)).toBeUndefined();
    expect(readSelection(null)).toBeUndefined();
  });
});
