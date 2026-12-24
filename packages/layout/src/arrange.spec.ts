import { arrange, levelsOf, type FlowLayoutGraph, type FlowLayoutNode } from './arrange';
import { edgesOf, layoutNode } from './graphs.test-d';
import type { LayoutEngine, LayoutGraph } from './layout-engine';

const node = (id: string, parentId?: string, more: Partial<FlowLayoutNode> = {}): FlowLayoutNode => ({
  ...layoutNode(id, { width: 100, height: 40 }),
  parentId,
  ...more,
});
const graph = (
  nodes: readonly FlowLayoutNode[],
  pairs: readonly (readonly [string, string])[] = [],
): FlowLayoutGraph => ({ nodes, edges: edgesOf(pairs), direction: 'TB', nodeSpacing: 10, layerSpacing: 10 });

/** Puts nodes in a row, away from the origin, and remembers what it was asked. */
function rowEngine() {
  const asked: LayoutGraph[] = [];
  const engine: LayoutEngine = {
    layout: (level) => {
      asked.push(level);
      let x = -500;
      const positions = level.nodes.map(({ id, width }) => {
        const left = x;
        x += width + level.nodeSpacing;
        return { id, x: left, y: 77 };
      });
      return { positions };
    },
  };
  return { engine, asked, ids: () => asked.map(({ nodes }) => nodes.map(({ id }) => id).join()) };
}

const padding = { top: 30, right: 20, bottom: 10, left: 5 };
const { signal } = new AbortController();
const options = (engine: LayoutEngine) => ({ engine, padding, memory: new Map(), signal });

describe('levelsOf', () => {
  it('ignores a parent that is missing, and the parents of a circle', () => {
    const levels = levelsOf([node('a', 'gone'), node('b', 'c'), node('c', 'b'), node('d', 'd'), node('e', 'a')]);
    expect([...levels].map(([parent, nodes]) => [parent, nodes.map(({ id }) => id)])).toEqual([
      [null, ['a', 'b', 'c', 'd']],
      ['a', ['e']],
    ]);
  });
});

describe('arrange', () => {
  it('puts the result at the origin, wherever the engine had it', async () => {
    const { placements } = await arrange(graph([node('a'), node('b')]), options(rowEngine().engine));
    expect(Object.fromEntries(placements)).toEqual({ a: { x: 0, y: 0 }, b: { x: 110, y: 0 } });
  });

  it('lays out children inside their parent, which gets the size they need, at every depth', async () => {
    const { engine, ids } = rowEngine();
    const nodes = [node('outer'), node('inner', 'outer'), node('a', 'inner'), node('b', 'inner'), node('c', 'outer')];
    const { placements } = await arrange(graph(nodes), options(engine));
    expect(ids()).toEqual(['a,b', 'inner,c', 'outer']);
    const inner = { width: 5 + 100 + 10 + 100 + 20, height: 30 + 40 + 10 };
    expect(Object.fromEntries(placements)).toEqual({
      a: { x: 5, y: 30 },
      b: { x: 115, y: 30 },
      inner: { x: 5, y: 30, ...inner },
      c: { x: 5 + inner.width + 10, y: 30 },
      outer: { x: 0, y: 0, width: 5 + inner.width + 10 + 100 + 20, height: 30 + inner.height + 10 },
    });
  });

  it('gives an edge to the parent in which its two ends part', async () => {
    const { engine, asked } = rowEngine();
    const nodes = [node('g'), node('h'), node('a', 'g'), node('b', 'g'), node('c', 'h'), node('d')];
    const pairs = [
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'd'],
      ['g', 'a'],
      ['d', 'd'],
      ['a', 'nowhere'],
    ] as const;
    await arrange(graph(nodes, pairs), options(engine));
    const edges = asked.map((level) => level.edges.map(({ id, source, target }) => [id, source, target]));
    expect(edges).toEqual([
      [['a-b', 'a', 'b']],
      [],
      [
        ['a-c', 'g', 'h'],
        ['b-d', 'g', 'd'],
      ],
    ]);
  });

  it('leaves fixed nodes where they are and shifts the others to them', async () => {
    const nodes = [node('a'), node('b', undefined, { x: 1000, y: 200, fixed: true }), node('c')];
    const { placements } = await arrange(graph(nodes), options(rowEngine().engine));
    expect(Object.fromEntries(placements)).toEqual({
      a: { x: 890, y: 200 },
      b: { x: 1000, y: 200 },
      c: { x: 1110, y: 200 },
    });
  });

  it('puts nothing over the left and upper side of a parent because of a fixed child', async () => {
    const nodes = [node('g'), node('a', 'g'), node('b', 'g', { x: 6, y: 1, fixed: true })];
    const { placements } = await arrange(graph(nodes), options(rowEngine().engine));
    expect(placements.get('a')).toEqual({ x: 5, y: 30 });
    expect(placements.get('b')).toEqual({ x: 6, y: 1 });
  });

  it('leaves a node alone the engine says nothing about, and ignores one nobody knows', async () => {
    const engine: LayoutEngine = {
      layout: () => ({
        positions: [
          { id: 'a', x: 9, y: 9 },
          { id: 'stranger', x: -1000, y: 0 },
        ],
      }),
    };
    const { placements } = await arrange(graph([node('a'), node('b', undefined, { x: 7, y: 8 })]), options(engine));
    expect(Object.fromEntries(placements)).toEqual({ a: { x: 0, y: 0 }, b: { x: 7, y: 8 } });
    const silent = await arrange(
      graph([node('b', undefined, { x: 7, y: 8 })]),
      options({ layout: () => ({ positions: [] }) }),
    );
    expect(Object.fromEntries(silent.placements)).toEqual({ b: { x: 7, y: 8 } });
  });

  it.each([NaN, Infinity])('refuses the place %s', async (x) => {
    const engine: LayoutEngine = { layout: () => ({ positions: [{ id: 'a', x, y: 0 }] }) };
    await expect(arrange(graph([node('a')]), options(engine))).rejects.toThrow('no place for "a"');
  });
});

describe('arrange after a change', () => {
  const nodes = [node('g'), node('h'), node('a', 'g'), node('b', 'h', { x: 9 }), node('c', 'h', { x: 5 })];

  it('asks the engine for nothing when only places have changed', async () => {
    const { engine, asked } = rowEngine();
    const first = await arrange(graph(nodes), options(engine));
    asked.length = 0;
    const moved = nodes.map((each) => ({ ...each, x: each.x + 50 }));
    const second = await arrange(graph(moved), { ...options(engine), memory: first.memory });
    expect(asked).toEqual([]);
    expect(second.placements).toEqual(first.placements);
  });

  it('asks for the parent with the change and the parents around it, and says the graph is not new', async () => {
    const { engine, asked, ids } = rowEngine();
    const first = await arrange(graph(nodes), options(engine));
    expect(asked.map(({ incremental }) => incremental)).toEqual([false, false, false]);
    asked.length = 0;
    await arrange(graph([...nodes, node('d', 'h', { x: 7 })]), { ...options(engine), memory: first.memory });
    // In the order in which they stand now.
    expect(ids()).toEqual(['c,d,b', 'g,h']);
    expect(asked.every(({ incremental }) => incremental)).toBe(true);
  });

  it('stops at a parent that keeps its size', async () => {
    const { engine, ids, asked } = rowEngine();
    const first = await arrange(graph(nodes), options(engine));
    asked.length = 0;
    await arrange(graph(nodes, [['b', 'c']]), { ...options(engine), memory: first.memory });
    expect(ids()).toEqual(['c,b']);
  });
});
