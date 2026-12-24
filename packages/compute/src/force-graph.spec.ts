import { simulate } from './force';
import { toForceLayout, toForceTask, type ForceGraph, type ForceNode } from './force-graph';
import { graphOf, overlaps } from './graphs.test-d';

function layOut(graph: ForceGraph) {
  const task = toForceTask(graph);
  simulate(task);
  return toForceLayout(graph, task.x, task.y);
}
const card = (id: string, more: Partial<ForceNode> = {}): ForceNode => ({
  id,
  width: 100,
  height: 40,
  x: 0,
  y: 0,
  ...more,
});
const centerOf = (graph: ForceGraph, id: string) => {
  const index = graph.nodes.findIndex((node) => node.id === id);
  const { x = NaN, y = NaN } = layOut(graph).positions[index] ?? {};
  return { x: x + (graph.nodes[index]?.width ?? 0) / 2, y: y + (graph.nodes[index]?.height ?? 0) / 2 };
};

describe('a force layout', () => {
  it.each([11, 200, 500])('puts none of %i nodes on another', (count) => {
    const graph = graphOf(count);
    expect(overlaps(graph, layOut(graph))).toEqual([]);
  });

  it('puts linked nodes closer together than others', () => {
    const graph = { nodes: ['a', 'b', 'c'].map((id) => card(id)), edges: [{ source: 'a', target: 'c' }] };
    const [a, b, c] = ['a', 'b', 'c'].map((id) => centerOf(graph, id));
    const distance = (one = { x: NaN, y: NaN }, two = { x: NaN, y: NaN }) => Math.hypot(one.x - two.x, one.y - two.y);
    expect(distance(a, c)).toBeLessThan(distance(a, b));
    expect(distance(a, c)).toBeLessThan(distance(b, c));
  });

  it('pushes nodes further apart with more repulsion', () => {
    const spread = (repulsion: number) => {
      const xs = layOut({ ...graphOf(60), repulsion }).positions.map(({ x }) => x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(spread(5000)).toBeGreaterThan(spread(100) * 1.2);
  });

  it('keeps the least space between two nodes', () => {
    const graph = { nodes: [card('a'), card('b')], edges: [{ source: 'a', target: 'b' }], repulsion: 0 };
    const at = (nodeSpacing: number) => {
      const wide = { ...graph, nodeSpacing, layerSpacing: 0 };
      const [a, b] = [centerOf(wide, 'a'), centerOf(wide, 'b')];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    expect(at(80)).toBeGreaterThan(at(0) + 60);
  });

  it('leaves fixed nodes where they are, however far away, and arranges the others around them', () => {
    const fixed = card('home', { x: 4_000_000.25, y: -2_000_000.5, fixed: true });
    const graph = { nodes: [fixed, card('a'), card('b')], edges: [{ source: 'home', target: 'a' }] };
    const [home, a, b] = layOut(graph).positions;
    expect(home).toEqual({ id: 'home', x: 4_000_000.25, y: -2_000_000.5 });
    for (const other of [a, b]) {
      expect(Math.abs((other?.x ?? NaN) - fixed.x)).toBeLessThan(1000);
      expect(Math.abs((other?.y ?? NaN) - fixed.y)).toBeLessThan(1000);
    }
  });

  it('moves the nodes less when it goes on from an earlier layout', () => {
    const graph = graphOf(60);
    const first = layOut(graph);
    const nodes = graph.nodes.map((node, index) => ({ ...node, ...first.positions[index] }));
    const edges = [...graph.edges, { source: 'n3', target: 'n50' }];
    const moved = (incremental: boolean) =>
      layOut({ ...graph, nodes, edges, incremental })
        .positions.map(({ x, y }, index) => Math.hypot(x - (nodes[index]?.x ?? NaN), y - (nodes[index]?.y ?? NaN)))
        .reduce((sum, each) => sum + each, 0);
    expect(moved(true)).toBeLessThan(moved(false) / 2);
  });
});

describe('input that is not a plain graph', () => {
  it('may be empty or one node', () => {
    expect(layOut({ nodes: [], edges: [] })).toEqual({ positions: [] });
    const [only] = layOut({ nodes: [card('a')], edges: [] }).positions;
    expect(Math.abs(only?.x ?? NaN)).toBeLessThan(100);
  });

  it('may have numbers that are none', () => {
    const nodes = [
      card('a', { x: NaN, width: NaN }),
      card('b', { y: Infinity, height: -Infinity }),
      card('c', { width: 1e300 }),
      card('d'),
    ];
    const edges = [{ source: 'a', target: 'b' }];
    for (const more of [{}, { incremental: true }, { nodeSpacing: NaN, layerSpacing: NaN }, { repulsion: Infinity }]) {
      const { positions } = layOut({ nodes, edges, ...more });
      expect(positions.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
      expect(positions.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
    }
  });

  it('may ask for no steps', () => {
    const nodes = [card('a', { x: 10, y: 20 }), card('b', { x: 300, y: 20 })];
    for (const steps of [0, -5, NaN]) {
      const { positions } = layOut({ nodes, edges: [], incremental: true, steps });
      expect(positions.map(({ x }) => Math.round(x))).toEqual([10, 300]);
    }
  });

  it('may have edges to nowhere and from a node to itself, which do not count', () => {
    const nodes = [card('a'), card('b')];
    const edges = [
      { source: 'a', target: 'a' },
      { source: 'a', target: 'gone' },
      { source: 'gone', target: 'b' },
    ];
    expect(layOut({ nodes, edges })).toEqual(layOut({ nodes, edges: [] }));
  });
});
