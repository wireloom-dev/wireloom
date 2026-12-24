import ELK from 'elkjs/lib/elk.bundled.js';
import { serveLayout, type LayoutDirection, type LayoutEngine, type LayoutGraph } from '@wireloom/layout';
import { forceEngine } from '@wireloom/layout/d3-force';
import { treeEngine } from '@wireloom/layout/d3-hierarchy';
import { dagreEngine } from '@wireloom/layout/dagre';
import { elkEngine } from '@wireloom/layout/elk';
import { LAYOUTING, layoutGraph, layoutNode, overlaps } from './graphs.test-d';

const { signal } = new AbortController();
const elk = () => elkEngine({ elk: () => new ELK() });

const layered: [string, () => LayoutEngine][] = [
  ['dagre', () => dagreEngine()],
  ['ELK', elk],
  ['d3-hierarchy', () => treeEngine()],
];
const all: [string, () => LayoutEngine][] = [...layered, ['d3-force', () => forceEngine()]];

async function layOut(engine: LayoutEngine, graph: LayoutGraph) {
  const { positions } = await engine.layout(graph, signal);
  const at = new Map(positions.map(({ id, x, y }) => [id, { x, y }]));
  return { positions, at: (id: string) => at.get(id) ?? { x: NaN, y: NaN } };
}

describe.each(all)('%s', (_, create) => {
  const example = layoutGraph(LAYOUTING.nodes, LAYOUTING.edges);

  it('lays out the graph of the Layouting example, no node on another', async () => {
    const { positions } = await layOut(create(), example);
    expect(positions.map(({ id }) => id).sort()).toEqual([...LAYOUTING.nodes].sort());
    expect(positions.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
    expect(overlaps(example, positions)).toEqual([]);
  });

  it('gives the same answer twice, and changes nothing of what it is given', async () => {
    const before = structuredClone(example);
    const engine = create();
    const { positions } = await layOut(engine, example);
    expect((await layOut(engine, example)).positions).toEqual(positions);
    expect(example).toEqual(before);
  });

  it('takes and returns data that survive the way to a worker', async () => {
    const { positions } = await layOut(create(), structuredClone(example));
    expect(structuredClone(positions)).toEqual(positions);
  });

  it('copes with a circle, two edges between two nodes, a node with two sources and a node without an edge', async () => {
    const graph = layoutGraph(['a', 'b', 'c', 'alone'], [], {
      edges: [
        ['1', 'a', 'b'],
        ['2', 'a', 'b'],
        ['3', 'b', 'c'],
        ['4', 'c', 'a'],
        ['5', 'a', 'c'],
      ].map(([id = '', source = '', target = '']) => ({ id, source, target })),
    });
    const { positions } = await layOut(create(), graph);
    expect(positions).toHaveLength(4);
    expect(overlaps(graph, positions)).toEqual([]);
  });

  it('keeps nodes of different sizes apart', async () => {
    const sizes = [
      [40, 200],
      [300, 30],
      [80, 80],
      [150, 50],
    ];
    const ids = ['root', 'a', 'b', 'c'];
    const graph = layoutGraph(
      ids,
      [
        ['root', 'a'],
        ['root', 'b'],
        ['root', 'c'],
      ],
      { nodes: ids.map((id, i) => layoutNode(id, { width: sizes[i]?.[0] ?? 0, height: sizes[i]?.[1] ?? 0 })) },
    );
    const { positions } = await layOut(create(), graph);
    expect(overlaps(graph, positions)).toEqual([]);
  });
});

describe.each(layered)('%s, in layers', (_, create) => {
  const directions: [LayoutDirection, 'x' | 'y', number][] = [
    ['TB', 'y', 1],
    ['BT', 'y', -1],
    ['LR', 'x', 1],
    ['RL', 'x', -1],
  ];

  it.each(directions)('points the edges %s', async (direction, axis, sign) => {
    const graph = layoutGraph(LAYOUTING.nodes, LAYOUTING.edges, { direction });
    const { at, positions } = await layOut(create(), graph);
    for (const [source, target] of LAYOUTING.edges) {
      expect((at(target)[axis] - at(source)[axis]) * sign, `${source} to ${target}`).toBeGreaterThan(0);
    }
    expect(overlaps(graph, positions)).toEqual([]);
  });

  it('leaves the space it is told to', async () => {
    const graph = layoutGraph(
      ['a', 'b', 'c'],
      [
        ['a', 'b'],
        ['a', 'c'],
      ],
      { nodeSpacing: 33, layerSpacing: 77 },
    );
    const { at } = await layOut(create(), graph);
    expect(at('b').y - at('a').y).toBeCloseTo(50 + 77);
    expect(Math.abs(at('b').x - at('c').x)).toBeCloseTo(150 + 33);
  });

  it.each(['TB', 'LR'] as const)(
    'keeps the order the nodes have when it starts from a layout %s',
    async (direction) => {
      const flip = ({ x, y }: { x: number; y: number }) => (direction === 'TB' ? { x, y } : { x: y, y: x });
      const ids = ['root', 'a', 'b', 'c'];
      const pairs = [
        ['root', 'a'],
        ['root', 'b'],
        ['root', 'c'],
      ] as const;
      const places = { c: 0, a: 200, root: 200, b: 400 };
      const graph = layoutGraph(ids, pairs, {
        incremental: true,
        direction,
        nodes: Object.entries(places).map(([id, x]) => layoutNode(id, flip({ x, y: id === 'root' ? 0 : 200 }))),
      });
      const { at } = await layOut(create(), graph);
      expect(['a', 'b', 'c'].sort((one, two) => flip(at(one)).x - flip(at(two)).x)).toEqual(['c', 'a', 'b']);
    },
  );
});

describe('treeEngine', () => {
  it('puts all leaves into the last layer as a cluster', async () => {
    const graph = layoutGraph(
      ['a', 'b', 'c', 'd'],
      [
        ['a', 'b'],
        ['a', 'c'],
        ['c', 'd'],
      ],
    );
    const { at } = await layOut(treeEngine({ shape: 'cluster' }), graph);
    expect(at('b').y).toBe(at('d').y);
    expect((await layOut(treeEngine(), graph)).at('b').y).toBe(at('c').y);
  });

  it('has a layout for a node with an empty id', async () => {
    expect((await layOut(treeEngine(), layoutGraph(['', 'a'], [['', 'a']]))).positions).toHaveLength(2);
  });
});

describe('dagreEngine', () => {
  it('passes its own options on', async () => {
    const graph = layoutGraph(LAYOUTING.nodes, LAYOUTING.edges);
    const { positions } = await layOut(dagreEngine(), graph);
    const leaning = await layOut(dagreEngine({ align: 'UL', ranker: 'longest-path', edgeSpacing: 5 }), graph);
    expect(leaning.positions).not.toEqual(positions);
    expect(overlaps(graph, leaning.positions)).toEqual([]);
  });
});

describe('forceEngine', () => {
  const chain = [
    ['a', 'b'],
    ['b', 'c'],
  ] as const;

  it('leaves fixed nodes where they are and arranges the others around them', async () => {
    const graph = layoutGraph(['a', 'b', 'c'], chain, {
      nodes: ['a', 'b', 'c'].map((id) => layoutNode(id, { x: 1000, y: 500, fixed: id === 'b' })),
    });
    const { at } = await layOut(forceEngine(), graph);
    expect(at('b')).toEqual({ x: 1000, y: 500 });
    expect(Math.hypot(at('a').x - 1000, at('a').y - 500)).toBeLessThan(500);
  });

  it('starts from an earlier layout, so that a new node moves the others less', async () => {
    const first = await layOut(forceEngine(), layoutGraph(['a', 'b', 'c'], chain));
    const nodes = ['a', 'b', 'c', 'd'].map((id) => layoutNode(id, id === 'd' ? { x: 300, y: 300 } : first.at(id)));
    const pairs = [...chain, ['c', 'd']] as const;
    const travelled = async (incremental: boolean) => {
      const { at } = await layOut(forceEngine(), layoutGraph([], pairs, { nodes, incremental }));
      return ['a', 'b', 'c'].reduce(
        (sum, id) => sum + Math.hypot(at(id).x - first.at(id).x, at(id).y - first.at(id).y),
        0,
      );
    };
    expect(await travelled(true)).toBeLessThan(await travelled(false));
  });

  it('spreads more with more repulsion', async () => {
    const graph = layoutGraph(['a', 'b', 'c'], chain);
    const width = async (repulsion: number) => {
      const { at } = await layOut(forceEngine({ repulsion, steps: 100 }), graph);
      return Math.hypot(at('a').x - at('c').x, at('a').y - at('c').y);
    };
    expect(await width(5000)).toBeGreaterThan(await width(100));
  });
});

describe('elkEngine', () => {
  const graph = layoutGraph(LAYOUTING.nodes, LAYOUTING.edges);

  it('makes ELK once, with the first layout, and ends its worker when it is released', async () => {
    const made: InstanceType<typeof ELK>[] = [];
    const ended = vi.fn();
    const engine = elkEngine({
      elk: () => {
        const one = new ELK();
        vi.spyOn(one, 'terminateWorker').mockImplementation(ended);
        made.push(one);
        return one;
      },
    });
    engine.release?.();
    expect(made).toHaveLength(0);
    await layOut(engine, graph);
    await layOut(engine, graph);
    expect(made).toHaveLength(1);
    engine.release?.();
    await Promise.resolve();
    expect(ended).toHaveBeenCalledTimes(1);
    await layOut(engine, graph);
    expect(made).toHaveLength(2);
  });

  it('ends the worker of a layout that is taken back, unless another one waits for it', async () => {
    const ended = vi.fn();
    const engine = elkEngine({
      elk: () => Promise.resolve({ layout: () => new Promise(() => undefined), terminateWorker: ended } as never),
    });
    const one = new AbortController();
    const two = new AbortController();
    void engine.layout(graph, one.signal);
    void engine.layout(graph, two.signal);
    engine.release?.();
    one.abort();
    await Promise.resolve();
    expect(ended).not.toHaveBeenCalled();
    two.abort();
    await Promise.resolve();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('says nothing about nodes ELK says nothing about', async () => {
    const answers = [{ id: '' }, { id: '', children: [{ id: '1' }] }];
    const engine = elkEngine({
      elk: () => ({ layout: () => Promise.resolve(answers.shift()), terminateWorker: () => undefined }) as never,
    });
    expect((await layOut(engine, graph)).positions).toEqual([]);
    expect((await layOut(engine, graph)).positions).toEqual([{ id: '1', x: 0, y: 0 }]);
  });

  it('is told the layout options of the application', async () => {
    const { positions } = await layOut(elk(), graph);
    const engine = elkEngine({ elk: () => new ELK(), layoutOptions: { 'elk.algorithm': 'mrtree' } });
    expect((await layOut(engine, graph)).positions).not.toEqual(positions);
  });

  it.each([
    ['an error', () => new Error('broken')],
    ['a copy of an error', () => ({ message: 'broken' })],
  ])('rejects with %s of ELK, and is still usable', async (_, error) => {
    let fails = true;
    const engine = elkEngine({
      elk: () => {
        const one = new ELK();
        const layout = one.layout.bind(one);
        vi.spyOn(one, 'layout').mockImplementation(async (...args) => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error -- ELK rejects with what its worker has sent
          if (fails) throw error();
          return layout(...args);
        });
        return one;
      },
    });
    await expect(layOut(engine, graph)).rejects.toThrow('broken');
    fails = false;
    expect((await layOut(engine, graph)).positions).toHaveLength(11);
  });
});

it('serves an adapter from a worker', async () => {
  const { port1, port2 } = new MessageChannel();
  serveLayout(dagreEngine(), port2);
  port2.start();
  const graph = layoutGraph(LAYOUTING.nodes, LAYOUTING.edges);
  const answer = new Promise((resolve) => {
    port1.onmessage = ({ data }: MessageEvent<unknown>) => {
      resolve(data);
    };
  });
  port1.postMessage({ id: 7, graph });
  expect(await answer).toEqual({ id: 7, result: await dagreEngine().layout(graph, signal) });
  port1.close();
  port2.close();
});
