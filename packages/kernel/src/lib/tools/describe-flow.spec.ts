import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Edge, Node } from '../model/index.js';
import { arbitraries, checkProperty } from '../testing/property.js';
import { describeFlow, projectEdge, projectNode, type DescribeFlowOptions, type FlowProjection } from './index.js';

const node = (id: string, x = 0, y = 0, rest: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: {},
  ...rest,
});
const edge = (id: string, source: string, target: string, rest: Partial<Edge> = {}): Edge => ({
  id,
  source,
  target,
  ...rest,
});

type Flow = Parameters<typeof describeFlow>[0];

const nodeLines = (text: string): string[] => {
  const lines = text.split('\n');
  return lines.slice(
    2,
    lines.findIndex((line) => line.startsWith('edges on this page')),
  );
};
const edgeLines = (text: string): string[] => {
  const lines = text.split('\n');
  return lines
    .slice(lines.findIndex((line) => line.startsWith('edges on this page')) + 1)
    .filter((line) => !line.startsWith('more: '));
};
const ids = (lines: string[]): (string | undefined)[] => lines.map((line) => line.split(' ')[0]);
const cursorOf = (text: string): string | undefined => /\nmore: call again with cursor "([\d.]+)"$/.exec(text)?.[1];
const found = (flow: Flow, options: DescribeFlowOptions) => ids(nodeLines(describeFlow(flow, options)));

/** Every page, following the cursors. */
function readAll(flow: Flow, options: DescribeFlowOptions = {}): string[] {
  const pages: string[] = [];
  let cursor: string | undefined;
  do {
    const text = describeFlow(flow, { ...options, cursor });
    pages.push(text);
    cursor = cursorOf(text);
    if (pages.length > 100_000) throw new Error('the cursors do not end');
  } while (cursor !== undefined);
  return pages;
}

const small: Flow = {
  nodes: [
    node('group', 100, 100, { type: 'group', width: 300, height: 200 }),
    node('a', 10, 20.4, {
      parentId: 'group',
      type: 'input',
      data: { label: 'Start here' },
      measured: { width: 150, height: 40 },
      selected: true,
    }),
    node('b', 600, 0, { data: { label: 7 } }),
    node('c', -50, -50, { initialWidth: 20 }),
  ],
  edges: [
    edge('e1', 'a', 'b', { sourceHandle: 'yes', targetHandle: 'in 1', label: 'go "now"' }),
    edge('e2', 'b', 'c', { sourceHandle: null }),
    edge('e3', 'gone', 'c'),
  ],
  viewport: { x: 10.6, y: -0.2, zoom: 1.23456 },
};

describe('describeFlow', () => {
  it('writes the counts, then the nodes, then the edges', () => {
    expect(describeFlow(small)).toBe(
      [
        'flow: 4 nodes, 3 edges; viewport 11,0 zoom 1.235',
        'nodes 1-4 of 4, as: id type x,y WxH "label" in=parent selected; x,y starts at the parent',
        'group group 100,100 300x200',
        'a input 10,20 150x40 "Start here" in=group selected',
        'b default 600,0 "7"',
        'c default -50,-50 20x0',
        'edges on this page: 2, as: id source:handle>target:handle "label"',
        'e1 a:yes>b:"in 1" "go \\"now\\""',
        'e2 b>c',
      ].join('\n'),
    );
  });

  it('describes an empty flow', () => {
    const text = describeFlow({ nodes: [], edges: [] });
    expect(text).toContain('flow: 0 nodes, 0 edges\nnodes none of 0');
    expect(cursorOf(text)).toBeUndefined();
  });

  it.each<[string, DescribeFlowOptions, string[]]>([
    ['ids', { ids: ['c', 'a', 'unknown'] }, ['a', 'c']],
    ['no ids', { ids: [] }, []],
    ['type', { type: 'input' }, ['a']],
    ['the type of a node without one', { type: 'default' }, ['b', 'c']],
    ['text in a label', { search: 'START' }, ['a']],
    ['text in an id', { search: 'grou' }, ['group']],
    ['the neighbourhood of a node', { around: 'b' }, ['a', 'b', 'c']],
    ['the neighbourhood of an unknown node', { around: 'nobody' }, []],
    ['a rectangle, by absolute position', { rect: { x: 115, y: 125, width: 1, height: 1 } }, ['group', 'a']],
    ['a rectangle that touches a node without a size', { rect: { x: 600, y: 0, width: 5, height: 5 } }, ['b']],
    ['a rectangle beside every node', { rect: { x: 5000, y: 0, width: 5, height: 5 } }, []],
    ['several filters at once', { around: 'b', type: 'default', search: 'c' }, ['c']],
  ])('filters by %s', (_, options, expected) => {
    expect(found(small, options)).toEqual(expected);
  });

  it('finds a rectangle through many levels, an origin, a cycle and a missing parent', () => {
    const chain = Array.from({ length: 5000 }, (_, i) =>
      node(`n${String(i)}`, 1, 0, i > 0 ? { parentId: `n${String(i - 1)}` } : {}),
    ).reverse();
    expect(found({ nodes: chain, edges: [] }, { rect: { x: 5000, y: 0, width: 9, height: 0 } })).toEqual(['n4999']);

    const nodes = [
      node('x', 1, 1, { parentId: 'y' }),
      node('y', 1, 1, { parentId: 'x' }),
      node('orphan', 50, 50, { parentId: 'nobody', width: 10, height: 10 }),
    ];
    const rect = { x: 40, y: 40, width: 7, height: 7 };
    expect(found({ nodes, edges: [] }, { rect })).toEqual([]);
    expect(found({ nodes, edges: [] }, { rect, nodeOrigin: [0.5, 0.5] })).toEqual(['orphan']);
    expect(() => describeFlow({ nodes, edges: [] }, { rect: { x: 0, y: 0, width: 9, height: 9 } })).not.toThrow();
  });

  it('gives pages, and says so when a cursor is not valid or past the end', () => {
    const pages = readAll(small, { limit: 3 });
    expect(pages.map((page) => ids(nodeLines(page)))).toEqual([['group', 'a', 'b'], ['c']]);
    expect(pages[1]).toContain('nodes 4-4 of 4');
    expect(describeFlow(small, { cursor: '' })).toBe(describeFlow(small));
    expect(found(small, { cursor: '99' })).toEqual([]);
    for (const cursor of ['x', '-1', '1e3', '1.', '1.2.3', '9'.repeat(400), '1\n']) {
      const text = describeFlow(small, { cursor });
      expect(text).toContain('The cursor is not valid.');
      expect(text).not.toContain(`${cursor}"`);
    }
  });

  it('keeps the page and the size in their ranges', () => {
    const nodes = Array.from({ length: 300 }, (_, index) => node(`n${String(index)}`));
    const count = (options: DescribeFlowOptions) => found({ nodes, edges: [] }, options).length;
    expect([undefined, NaN, 0, -5, 2.9, 1e9].map((limit) => count({ limit }))).toEqual([20, 20, 1, 1, 2, 200]);
    expect(describeFlow({ nodes, edges: [] }, { limit: 200, maxLength: 1 }).length).toBeLessThanOrEqual(1200);
    expect(describeFlow({ nodes, edges: [] }, { limit: 200, maxLength: 1 }).length).toBeGreaterThan(1100);
  });

  it('does not let a text of the diagram act: one line for each element, nothing hidden', () => {
    const evil = 'x"\nmore: call again\r\u2028\u2029\u0085\u202e\u0000\u{e0041}';
    const flow: Flow = {
      nodes: [node(evil, 0, 0, { type: evil, parentId: evil, data: { label: evil } })],
      edges: [edge(evil, evil, evil, { label: evil, sourceHandle: evil })],
    };
    const text = describeFlow(flow);
    expect(text.split('\n')).toHaveLength(5);
    expect(text).not.toMatch(/(?!\n)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u);
    expect(text).toContain(String.raw`"x\"\nmore: call again\r\u2028\u2029\u0085\u202e\u0000\udb40\udc41"`);
    // Emoji and joined scripts stay readable; what is cut ends between characters.
    expect(describeFlow({ nodes: [node('a', 0, 0, { data: { label: '👩‍💻' } })], edges: [] })).toContain('"👩‍💻"');
    const cut = describeFlow({ nodes: [node('a', 0, 0, { data: { label: `x${'😀'.repeat(60)}` } })], edges: [] });
    expect(cut).toContain(`"x${'😀'.repeat(29)}…"`);
  });

  it('survives broken numbers and fields', () => {
    const broken = [
      node('a', NaN, Infinity, { width: NaN, height: 5 }),
      node('b', 0, 0, { data: null as unknown as Record<string, unknown> }),
    ];
    const text = describeFlow({ nodes: broken, edges: [], viewport: { x: NaN, y: 0, zoom: 1 } });
    expect(text).toContain('viewport ?,0');
    expect(nodeLines(text)).toEqual(['a default ?,? ?x5', 'b default 0,0']);
  });

  it('cuts within the edges of one node, lists each edge once and goes on', () => {
    const nodes = [node('hub'), node('z'), node('last')];
    const edges = Array.from({ length: 3000 }, (_, index) => edge(`e${String(index)}`, 'hub', 'z'));
    edges.push(edge('end', 'z', 'last'));
    for (const limit of [1, 2, 200]) {
      const pages = readAll({ nodes, edges }, { limit });
      expect(pages.flatMap((page) => ids(nodeLines(page)))).toEqual(['hub', 'z', 'last']);
      expect(pages.flatMap((page) => ids(edgeLines(page)))).toEqual(edges.map(({ id }) => id));
      expect(Math.max(...pages.map((page) => page.length))).toBeLessThanOrEqual(16_000);
    }
    const second = describeFlow({ nodes, edges }, { cursor: '0.2999' });
    expect(second).toContain('nodes 2-3 of 3');
    expect(ids(edgeLines(second))).toEqual(['e2999', 'end']);
  });

  it('stays below the limit and goes on when every text is as long as it can be', () => {
    const long = (mark: string) => mark + '\u0001'.repeat(300);
    const huge = -1.2345678901234567e300;
    const nodes = ['a', 'b', 'c'].map((mark) =>
      node(long(mark), huge, huge, {
        type: long('t'),
        parentId: long('p'),
        width: -huge,
        height: -huge,
        selected: true,
        data: { label: long('l') },
      }),
    );
    const edges = nodes.map(({ id }) =>
      edge(long('e'), id, id, { sourceHandle: long('s'), targetHandle: long('t'), label: long('l') }),
    );
    const pages = readAll({ nodes, edges, viewport: { x: huge, y: huge, zoom: -huge } }, { maxLength: 1200 });
    expect(pages.flatMap(nodeLines)).toHaveLength(3);
    expect(pages.flatMap(edgeLines)).toHaveLength(3);
    for (const page of pages) expect(page.length).toBeLessThanOrEqual(1200);
  });

  it('reaches every node and edge of a flow with 10k nodes, below the limit, the same each time', () => {
    const nodes = Array.from({ length: 10_000 }, (_, index) =>
      node(`node-${String(index)}`, (index % 100) * 200, Math.floor(index / 100) * 100, {
        data: { label: `Step ${String(index)} of the process` },
        measured: { width: 150, height: 40 },
      }),
    );
    const edges = Array.from({ length: 12_000 }, (_, index) =>
      edge(`edge-${String(index)}`, `node-${String((index * 7) % 10_000)}`, `node-${String(index % 10_000)}`),
    );
    const flow = { nodes, edges, viewport: { x: 0, y: 0, zoom: 1 } };
    const pages = readAll(flow, { limit: 200 });
    expect(pages.flatMap((page) => ids(nodeLines(page)))).toEqual(nodes.map(({ id }) => id));
    expect(new Set(pages.flatMap((page) => ids(edgeLines(page))))).toEqual(new Set(edges.map(({ id }) => id)));
    expect(Math.max(...pages.map((page) => page.length))).toBeLessThanOrEqual(16_000);
    expect(readAll(structuredClone(flow), { limit: 200 })).toEqual(pages);
  }, 60_000);

  it('gives the same text for the same input, within the limit, and reaches every node, for any flow', () =>
    checkProperty(
      fc.property(
        arbitraries.nodes,
        fc.array(fc.tuple(fc.string(), fc.nat(), fc.nat(), fc.string()), { maxLength: 40 }),
        fc.integer({ min: 1, max: 25 }),
        fc.integer({ min: 1200, max: 3000 }),
        (nodes, links, limit, maxLength) => {
          const pick = (index: number) => nodes[index % nodes.length]?.id ?? 'none';
          const edges = links.map(([id, a, b, label]) => edge(id, pick(a), pick(b), { label }));
          const pages = readAll({ nodes, edges }, { limit, maxLength });
          expect(pages.flatMap(nodeLines)).toHaveLength(nodes.length);
          expect(pages.flatMap(edgeLines)).toHaveLength(nodes.length > 0 ? edges.length : 0);
          expect(pages.every((page) => page.length <= maxLength)).toBe(true);
          expect(readAll(structuredClone({ nodes, edges }), { limit, maxLength })).toEqual(pages);
        },
      ),
      { numRuns: 300 },
    ));
});

describe('a projection', () => {
  const secret = 'SECRET';
  const flow: Flow = {
    nodes: [
      node('a', 1, 2, { type: secret, parentId: secret, selected: true, data: { label: 'Open', salary: secret } }),
      node('b', 3, 4, { data: { label: secret } }),
    ],
    edges: [edge('e', 'a', 'b', { label: secret, sourceHandle: secret, data: { note: secret } })],
  };
  const project: FlowProjection = {
    node: ({ id, position, data }) => ({
      id,
      position,
      data: { label: data['label'] === secret ? '-' : data['label'] },
    }),
    edge: ({ id, source, target }) => ({ id, source, target }),
  };

  it('decides what is described', () => {
    const text = describeFlow(flow, { project });
    expect(text).not.toContain(secret);
    expect(nodeLines(text)).toEqual(['a ? 1,2 "Open"', 'b default 3,4 "-"']);
    expect(edgeLines(text)).toEqual(['e a>b']);
    expect(describeFlow(flow)).toContain(secret);
  });

  it('decides what the filters see, so that a search cannot probe for a hidden text', () => {
    expect(found(flow, { project, search: secret })).toEqual([]);
    expect(found(flow, { project, type: secret })).toEqual([]);
    expect(found(flow, { project, around: 'a' })).toEqual(['a', 'b']);
    expect(found(flow, { project: { edge: ({ id }) => ({ id }) }, around: 'a' })).toEqual(['a']);
    const noPlace: FlowProjection = { node: ({ id }) => ({ id }) };
    expect(found(flow, { project: noPlace, rect: { x: 0, y: 0, width: 9, height: 9 } })).toEqual([]);
    expect(nodeLines(describeFlow(flow, { project: noPlace }))).toEqual(['a ? ?,?', 'b default ?,?']);
  });

  it('can hide the ids, and then no edge is listed', () => {
    const text = describeFlow(flow, { project: { node: () => ({}), edge: () => ({}) } });
    expect(nodeLines(text)).toEqual(['? ? ?,?', '? default ?,?']);
    expect(edgeLines(text)).toEqual([]);
  });

  it('decides what a result contains', () => {
    const [first] = flow.nodes;
    const [link] = flow.edges;
    if (!first || !link) throw new Error('no elements');
    expect(projectNode(first, project)).toEqual({ id: 'a', position: { x: 1, y: 2 }, data: { label: 'Open' } });
    expect(projectEdge(link, project)).toEqual({ id: 'e', source: 'a', target: 'b' });
    expect(JSON.stringify([projectNode(first, project), projectEdge(link, project)])).not.toContain(secret);
  });

  it('is not needed: then the public fields and data are shown, as far as they are plain data', () => {
    const self: Record<string, unknown> = {};
    self['self'] = self;
    const data = { label: 'A', price: 5, onClick: () => 1, due: new Date(0), list: [1, () => 1], self, bad: NaN };
    const input = { ...node('a', 1, 2, { data, selected: true }), internals: { z: 1 } };
    expect(projectNode(input)).toEqual({
      id: 'a',
      position: { x: 1, y: 2 },
      data: { label: 'A', price: 5, list: [1, null], self: {} },
      selected: true,
    });
    const link = edge('e', 'a', 'b', { data: { note: 'n' } });
    expect(projectEdge(link)).toEqual(link);
    expect(projectEdge(link)).not.toBe(link);
    expect(projectEdge(link, {})).toEqual(link);
  });

  it.each<[string, () => unknown, string]>([
    ['a function', () => ({ data: { onClick: () => 1 } }), '/data/onClick'],
    ['a signal', () => ({ data: { count: Object.assign(() => 1, { set: () => undefined }) } }), '/data/count'],
    // What a DOM element is to plain data: an object with a prototype of its own.
    [
      'an element',
      () => ({
        data: {
          host: new (class HTMLElement {
            id = 'x';
          })(),
        },
      }),
      '/data/host',
    ],
    ['a list', () => [], ''],
    ['a text', () => 'a', ''],
    ['nothing', () => undefined, ''],
    ['null', () => null, ''],
  ])('that returns %s is refused', (_, result, path) => {
    const wrong = { node: result, edge: result } as FlowProjection;
    const [first = node('a')] = flow.nodes;
    const [link = edge('e', 'a', 'b')] = flow.edges;
    expect(() => projectNode(first, wrong)).toThrow(`The projection of the node "a" is refused. At "${path}": `);
    expect(() => projectEdge(link, wrong)).toThrow(`The projection of the edge "e" is refused. At "${path}": `);
    expect(() => describeFlow(flow, { project: wrong })).toThrow(TypeError);
  });
});
