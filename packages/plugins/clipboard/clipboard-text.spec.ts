import type { Edge, Node } from '@wireloom/kernel';
import { OnFlow, fakeClipboard, open, takeAway } from './clipboard-page.test-d';
import { fromText, toText } from './clipboard-text';

const node = (id: string, more: object = {}): Node => ({ id, position: { x: 0, y: 0 }, data: {}, ...more });
const edge = (id: string, source: string, target: string, more: object = {}): Edge => ({ id, source, target, ...more });
/** A text as anybody can write one. */
const text = (nodes: unknown, edges: unknown = [], more: object = {}): string =>
  JSON.stringify({ type: 'wireloom/elements', version: 1, nodes, edges, ...more });

afterEach(() => {
  takeAway();
  vi.restoreAllMocks();
});

describe('a text from the clipboard', () => {
  it('is the content that was written', () => {
    const content = {
      nodes: [node('a', { data: { list: [1, { deep: null }] }, width: 50 })],
      edges: [edge('e', 'a', 'a')],
    };
    expect(fromText(toText(content) ?? '')).toEqual({ content });
  });

  it('is none of ours in most cases, which is no problem', () => {
    for (const other of [
      '',
      'words',
      '{',
      'null',
      '{"a":1}',
      '["wireloom/elements"]',
      '{"b":"wireloom/elements"}',
      '{wireloom/elements',
    ])
      expect(fromText(other)).toEqual({});
  });

  it.each<[string, string]>([
    ['another version', text([], [], { version: 2 })],
    ['no list', text('all')],
    ['an id that is no text', text([node('a', { id: 1 })])],
    ['a node without a position', text([{ id: 'a', data: {} }])],
    ['a position beyond every number', text([node('a')]).replace('"x":0', '"x":1e999')],
    ['a position that is a text', text([node('a', { position: { x: '0', y: 0 } })])],
    ['a position nobody can scroll to', text([node('a', { position: { x: 0, y: -1e9 } })])],
    ['a size below zero', text([node('a', { width: -1 })])],
    ['data that is no object', text([node('a', { data: 'x' })])],
    [
      'a name that reaches the prototype',
      text([node('a')]).replace('"data":{}', '"data":{"__proto__":{"admin":true}}'),
    ],
    ['the same deep in the data', text([node('a')]).replace('"data":{}', '"data":{"b":[{"constructor":{}}]}')],
    [
      'data that is nested too deeply',
      text([node('a')]).replace('"data":{}', `"data":${'{"a":'.repeat(50)}1${'}'.repeat(50)}`),
    ],
    ['too many nodes', text(Array.from({ length: 10_001 }, (_, index) => node(String(index))))],
    ['a string that is too long', text([node('a', { data: { label: 'x'.repeat(1_000_001) } })])],
    ['a text that is too long', text([], [], { padding: 'x'.repeat(10_000_001) })],
  ])('is refused with %s', (_name, bad) => {
    const { content, problem } = fromText(bad);
    expect(content).toBeUndefined();
    expect(problem).toBeTruthy();
    expect(({} as { admin?: boolean }).admin).toBeUndefined();
  });

  it('loses what could run, cover the page or be run as a selector', () => {
    const bad = { style: { position: 'fixed' }, domAttributes: { onclick: 'alert(1)' }, selected: true, unknown: 1 };
    const { content } = fromText(
      text(
        [node('a', { ...bad, dragHandle: '((', className: 'kept' })],
        [edge('e', 'a', 'a', { ...bad, labelStyle: 'x', labelBgStyle: 'x', animated: true })],
      ),
    );
    expect(content).toEqual({
      nodes: [node('a', { className: 'kept' })],
      edges: [edge('e', 'a', 'a', { animated: true })],
    });
  });
});

describe('pasting a text from outside', () => {
  it('works with what another tab has copied, and tells the filter', async () => {
    fakeClipboard(
      text(
        [node('x', { position: { x: 5000, y: 5000 } }), node('y', { position: { x: 5200, y: 5000 } })],
        [edge('e', 'x', 'y')],
      ),
    );
    const { page, flow, run, node: find } = await open(OnFlow);
    const outside: boolean[] = [];
    page.filter.set((content, from) => {
      outside.push(from);
      return content;
    });
    await flow.settle();
    const result = await run('paste');
    expect(outside).toEqual([true]);
    expect(result?.edges).toHaveLength(1);
    // In the middle of what is seen, because the place in the other flow means nothing here.
    const { width, height } = flow.runtime.viewport.size();
    const [x, y] = (result?.nodes ?? []).map((id) => find(id)?.position ?? { x: NaN, y: NaN });
    const size = flow.runtime.nodes.measured(result?.nodes[0] ?? '');
    expect(((x?.x ?? NaN) + (y?.x ?? NaN)) / 2).toBeCloseTo(width / 2);
    expect(Math.abs((x?.y ?? NaN) - height / 2)).toBeLessThanOrEqual(size?.height ?? 0);
    // The same again does not cover it.
    expect(find((await run('paste'))?.nodes[0])?.position.x).toBeCloseTo((x?.x ?? NaN) + 20);
  });

  it('makes a flow that is in order of one that is not', async () => {
    fakeClipboard(
      text(
        [
          node('p', { parentId: 'q', data: { was: 'p' } }),
          node('q', { parentId: 'p', data: { was: 'q' } }),
          node('self', { parentId: 'self', data: { was: 'self' } }),
          node('lost', { parentId: 'group', extent: 'parent', data: { was: 'lost' } }),
          node('lost', { data: { was: 'twice' } }),
          node('child', { parentId: 'late', data: { was: 'child' } }),
          node('late', { data: { was: 'late' } }),
        ],
        [edge('e', 'lost', 'late'), edge('e', 'late', 'lost'), edge('f', 'lost', 'a')],
      ),
    );
    const { page, run, node: find, edge: findEdge } = await open(OnFlow);
    const result = await run('paste');
    const added = (result?.nodes ?? []).map(find);
    const was = (name: string) => added.find((each) => each?.data['was'] === name);
    expect(added.map((each) => each?.data['was']).sort()).toEqual(['child', 'late', 'lost', 'p', 'q', 'self']);
    // One of a circle comes loose. A parent of the same name in this flow is not the one that was meant.
    expect([was('p'), was('q')].filter((each) => each?.parentId === undefined)).toHaveLength(1);
    expect(was('self')?.parentId).toBeUndefined();
    expect(was('lost')).not.toHaveProperty('parentId');
    expect(was('lost')).not.toHaveProperty('extent');
    expect(was('child')?.parentId).toBe(was('late')?.id);
    const order = page.nodes().map(({ id }) => id);
    expect(order.indexOf(was('late')?.id ?? '')).toBeLessThan(order.indexOf(was('child')?.id ?? ''));
    expect((result?.edges ?? []).map(findEdge).map((each) => [each?.source, each?.target])).toEqual([
      [was('lost')?.id, was('late')?.id],
      [was('late')?.id, was('lost')?.id],
    ]);
  });

  it('says in development why nothing is pasted, and throws nothing', async () => {
    fakeClipboard(text([node('a', { width: -1 })]));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { page, run } = await open(OnFlow);
    expect(await run('paste')).toEqual({ nodes: [], edges: [] });
    expect(page.nodes()).toHaveLength(5);
    expect(warn.mock.calls.flat().join()).toContain('clipboard-content');
  });
});
