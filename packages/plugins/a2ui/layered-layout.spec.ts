import { layeredLayout, settle, type FlowLayoutGraph, type FlowLayoutNode, type FlowDirection } from './layered-layout';

const box = (id: string, more: Partial<FlowLayoutNode> = {}): FlowLayoutNode => ({
  id,
  x: 0,
  y: 0,
  width: 100,
  height: 40,
  fixed: false,
  ...more,
});
const graph = (nodes: FlowLayoutNode[], edges: string[], direction: FlowDirection = 'TB'): FlowLayoutGraph => ({
  nodes,
  edges: edges.map((id) => ({ id, source: id.charAt(0), target: id.charAt(1) })),
  direction,
  nodeSpacing: 40,
  layerSpacing: 60,
  incremental: false,
});
const places = (problem: FlowLayoutGraph) =>
  Object.fromEntries(layeredLayout.layout(problem).positions.map(({ id, x, y }) => [id, [x, y]]));
const diamond = [box('a'), box('b'), box('c'), box('d')];
const diamondEdges = ['ab', 'ac', 'bd', 'cd'];

describe('layeredLayout', () => {
  it.each([
    ['TB', { a: [-50, 0], b: [-120, 100], c: [20, 100], d: [-50, 200] }],
    ['BT', { a: [-50, -40], b: [-120, -140], c: [20, -140], d: [-50, -240] }],
    ['LR', { a: [0, -20], b: [160, -60], c: [160, 20], d: [320, -20] }],
    ['RL', { a: [-100, -20], b: [-260, -60], c: [-260, 20], d: [-420, -20] }],
  ] as const)('puts each node after the ones before it: %s', (direction, expected) => {
    expect(places(graph(diamond, diamondEdges, direction))).toEqual(expected);
  });

  it('uncrosses the edges', () => {
    const at = places(graph([box('a'), box('b'), box('c'), box('d')], ['ad', 'bc']));
    expect((at['d']?.[0] ?? 0) < (at['c']?.[0] ?? 0)).toBe(true);
  });

  it('breaks a circle where it closes', () => {
    const at = places(graph([box('a'), box('b'), box('c')], ['ab', 'bc', 'ca']));
    expect([at['a']?.[1], at['b']?.[1], at['c']?.[1]]).toEqual([0, 100, 200]);
    const entered = places(graph([box('b'), box('c'), box('a')], ['bc', 'cb', 'ab']));
    expect([entered['a']?.[1], entered['b']?.[1], entered['c']?.[1]]).toEqual([0, 100, 200]);
  });

  it('ignores an edge to nowhere, one to itself, and an empty graph', () => {
    expect(places(graph([box('a')], ['aa', 'ax', 'xa']))).toEqual({ a: [-50, 0] });
    expect(places(graph([], []))).toEqual({});
  });

  it('goes through a chain as long as a diagram may be', () => {
    const nodes = Array.from({ length: 20_000 }, (_, index) => box(String(index)));
    const edges = nodes.slice(1).map(({ id }, index) => ({ id, source: String(index), target: id }));
    const { positions } = layeredLayout.layout({ ...graph(nodes, []), edges });
    expect(positions.at(-1)?.y).toBe(19_999 * 100);
  });
});

describe('settle', () => {
  it('puts the others around the nodes that have a place', () => {
    const problem = graph([box('a', { x: 1000, y: 500, fixed: true }), box('b')], ['ab']);
    expect(settle(problem, layeredLayout.layout(problem))).toEqual(new Map([['b', { x: 1000, y: 600 }]]));
  });

  it('goes past a node that is in the way', () => {
    const nodes = [box('a', { fixed: true }), box('x', { x: 10, y: 100, fixed: true }), box('b')];
    const answer = {
      positions: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 0, y: 100 },
      ],
    };
    expect(settle(graph(nodes, ['ab']), answer).get('b')).toEqual({ x: 150, y: 100 });
    expect(settle(graph(nodes, ['ab'], 'LR'), answer).get('b')).toEqual({ x: 0, y: 180 });
  });

  it('starts at 0, 0 when nothing has a place', () => {
    const problem = graph([box('a'), box('b')], ['ab'], 'RL');
    expect(settle(problem, layeredLayout.layout(problem))).toEqual(
      new Map([
        ['a', { x: 160, y: 0 }],
        ['b', { x: 0, y: 0 }],
      ]),
    );
  });

  it('takes from an engine what it can use', () => {
    const nodes = [box('a', { fixed: true, x: 5, y: 5 }), box('b'), box('c')];
    const positions = [
      { id: 'b', x: 1.4, y: 300 },
      { id: 'c', x: Number.NaN, y: 0 },
      { id: 'z', x: 0, y: 0 },
    ];
    expect(settle(graph(nodes, []), { positions })).toEqual(new Map([['b', { x: 145, y: 0 }]]));
  });
});
