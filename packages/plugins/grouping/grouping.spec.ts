import { TestBed } from '@angular/core/testing';
import { validateGraph, type Node } from '@wireloom/core';
import { Editor, diagram, open } from './grouping-page.test-d';

type Opened = Awaited<ReturnType<typeof open<Editor>>>;

/** Where every node is, by id. */
const places = ({ page, place }: Opened) => new Map(page.nodes().map(({ id }) => [id, place(id)]));

/** Expects that no node but the ones named has moved on the screen, up to the last digits of a sum. */
function expectSamePlaces(opened: Opened, before: ReturnType<typeof places>, except: readonly string[] = []) {
  for (const [id, at] of before) {
    const now = opened.place(id);
    if (!now || !at || except.includes(id)) continue;
    expect(now.x, id).toBeCloseTo(at.x, 6);
    expect(now.y, id).toBeCloseTo(at.y, 6);
  }
}

const parentOf = ({ node }: Opened, id: string) => node(id)?.parentId;
const isSound = ({ page }: Opened) => {
  expect(validateGraph(page.nodes(), page.edges())).toEqual([]);
};

describe('group.create', () => {
  it('puts the selected nodes into a new group around them, in one step and without moving them', async () => {
    const opened = await open(Editor);
    const { flow, run, page, steps } = opened;
    flow.runtime.selection.replace({ nodes: ['in', 'out'] });
    const before = places(opened);
    steps.length = 0;
    const id = await run<string>('group.create', { data: undefined });
    expect(steps).toHaveLength(1);
    expect(steps[0]?.meta).toMatchObject({ origin: 'user', label: 'group' });
    expect([parentOf(opened, 'in'), parentOf(opened, 'out')]).toEqual([id, id]);
    expect(opened.node(id)).toMatchObject({
      type: 'group',
      position: { x: -20, y: -20 },
      width: 990,
      height: 80,
      data: {},
    });
    expectSamePlaces(opened, before);
    expect(flow.runtime.nodes.selectedIds()).toEqual([id]);
    expect(page.nodes()[0]?.id).toBe(id);
    isSound(opened);
  });

  it('keeps what is inside a selected node there, and stays in the parent the nodes share', async () => {
    const opened = await open(Editor, (page) => {
      page.padding.set(0);
    });
    const before = places(opened);
    const id = await opened.run<string>('group.create', { nodes: ['c', 'h', 'a', 'nobody'], data: { label: 'New' } });
    expect(parentOf(opened, id)).toBe('g');
    expect(['a', 'h', 'c'].map((child) => parentOf(opened, child))).toEqual([id, id, 'h']);
    expect(opened.node(id)?.data).toEqual({ label: 'New' });
    // Nobody asked for the selection to change.
    expect(opened.flow.runtime.nodes.selectedIds()).toEqual([]);
    expectSamePlaces(opened, before);
    isSound(opened);
  });

  it('goes to the innermost parent that has all of the nodes', async () => {
    const opened = await open(Editor);
    const before = places(opened);
    const id = await opened.run<string>('group.create', { nodes: ['a', 'c'] });
    expect([parentOf(opened, id), parentOf(opened, 'c')]).toEqual(['g', id]);
    const other = await opened.run<string>('group.create', { nodes: ['b', 'out'] });
    expect(parentOf(opened, other)).toBeUndefined();
    expect(parentOf(opened, 'b')).toBe(other);
    expectSamePlaces(opened, before);
    isSound(opened);
  });

  it.each([
    ['another origin', [0.5, 0.5], undefined],
    [
      'an extent close to the nodes',
      [0, 0],
      [
        [-5, -5],
        [1000, 1000],
      ],
    ],
  ] as const)('leaves the nodes where they are with %s', async (_, origin, extent) => {
    const opened = await open(Editor, (page) => {
      page.origin.set([...origin]);
      if (extent) page.extent.set([[...extent[0]], [...extent[1]]]);
    });
    const before = places(opened);
    const id = await opened.run<string>('group.create', { nodes: ['in', 'out', 'g'] });
    expectSamePlaces(opened, before);
    await opened.run('group.dissolve', { nodes: [id] });
    expectSamePlaces(opened, before);
  });

  it('moves an extent of its own with the node to the new parent', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.update((nodes) =>
        nodes.map((node): Node =>
          node.id === 'a'
            ? {
                ...node,
                extent: [
                  [0, 0],
                  [400, 200],
                ],
              }
            : node,
        ),
      );
    });
    const before = places(opened);
    const id = await opened.run<string>('group.create', { nodes: ['a'] });
    const group = opened.node(id);
    // As seen from the group, whose corner is 9 and 0 units into `g`.
    expect(group?.position).toEqual({ x: -10, y: 0 });
    expect(opened.node('a')?.extent).toEqual([
      [10, 0],
      [410, 200],
    ]);
    await opened.run('group.dissolve', { nodes: [id] });
    expect(opened.node('a')?.extent).toEqual([
      [0, 0],
      [400, 200],
    ]);
    expectSamePlaces(opened, before);
  });

  it('answers null when there is nothing to group, and never uses an id twice', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.update((nodes) => [...nodes, { id: 'test-node-1', position: { x: 0, y: 900 }, data: {} }]);
    });
    expect(await opened.run('group.create')).toBeNull();
    expect(await opened.run('group.create', { nodes: ['nobody'] })).toBeNull();
    expect(opened.steps).toEqual([]);
    expect(await opened.run('group.create', { nodes: ['in'] })).toBe('test-node-1-2');
  });
});

describe('group.dissolve', () => {
  it('removes the group with its own edges and gives its children to its parent, without moving them', async () => {
    const opened = await open(Editor, (page) => {
      page.edges.update((edges) => [...edges, { id: 'in-h', source: 'in', target: 'h' }]);
    });
    const { flow, run, steps } = opened;
    const told: string[] = [];
    for (const name of ['edgesDelete', 'nodesDelete', 'delete'] as const) {
      flow.runtime.events.on(name, () => told.push(name));
    }
    flow.runtime.selection.replace({ nodes: ['h'] });
    steps.length = 0;
    const before = places(opened);
    expect(await run('group.dissolve')).toEqual(['h']);
    expect(steps).toHaveLength(1);
    expect(parentOf(opened, 'c')).toBe('g');
    expect(flow.edgeIds()).toEqual(['in-a', 'a-b', 'b-c', 'c-out']);
    expect(flow.runtime.nodes.selectedIds()).toEqual(['c']);
    expect(told).toEqual(['edgesDelete', 'nodesDelete', 'delete']);
    expectSamePlaces(opened, before);

    expect(await run('group.dissolve', { nodes: ['g', 'a'] })).toEqual(['g']);
    expect(opened.node('b')).not.toHaveProperty('extent');
    expect(['a', 'b', 'c'].map((id) => parentOf(opened, id))).toEqual([undefined, undefined, undefined]);
    expectSamePlaces(opened, before);
    isSound(opened);
  });

  it('dissolves groups in each other, and a collapsed one with everything in it', async () => {
    const opened = await open(Editor);
    const { edges } = opened.state();
    await opened.run('group.collapse', { nodes: ['g'] });
    // What is hidden stays as it is.
    expect(await opened.run('group.dissolve', { nodes: ['h'] })).toEqual([]);
    expect(await opened.run('group.dissolve', { nodes: ['g'] })).toEqual(['g']);
    expect(opened.shown()).toEqual(['in', 'a', 'b', 'h', 'c', 'out']);
    expect(opened.state().edges).toEqual(edges);

    opened.fixture.destroy();
    TestBed.resetTestingModule();
    const both = await open(Editor);
    const before = places(both);
    expect(await both.run('group.dissolve', { nodes: ['h', 'g'] })).toEqual(['g', 'h']);
    expect(both.page.nodes().some(({ parentId }) => parentId)).toBe(false);
    expectSamePlaces(both, before);
  });

  it('asks the guard about the group, and leaves alone what must not be deleted', async () => {
    const opened = await open(Editor);
    const asked: string[][] = [];
    let answer: boolean | Promise<boolean> = false;
    const end = opened.flow.runtime.transactions.guard({
      beforeDelete: ({ nodes }) => {
        asked.push(nodes.map(({ id }) => id));
        return answer;
      },
    });
    expect(await opened.run('group.dissolve', { nodes: ['h'] })).toEqual([]);
    expect(asked).toEqual([['h']]);
    answer = Promise.resolve(true);
    expect(await opened.run('group.dissolve', { nodes: ['h'] })).toEqual(['h']);
    end();
    opened.page.nodes.update((nodes) => nodes.map((node) => (node.id === 'g' ? { ...node, deletable: false } : node)));
    await opened.flow.settle();
    expect(await opened.run('group.dissolve', { nodes: ['g'] })).toEqual([]);
    expect(await opened.run('group.dissolve')).toEqual([]);
  });

  it('does nothing when the flow has ended before the guard answers', async () => {
    const opened = await open(Editor);
    let answer: (value: boolean) => void = () => undefined;
    opened.flow.runtime.transactions.guard({ beforeDelete: () => new Promise<boolean>((done) => (answer = done)) });
    const result = opened.flow.runtime.commands.execute('group.dissolve', { nodes: ['g'] });
    opened.fixture.destroy();
    answer(true);
    expect(await result).toEqual([]);
    expect(opened.page.nodes().some(({ id }) => id === 'g')).toBe(true);
  });
});

describe('a node that is dropped', () => {
  it('joins the group it lies on, in the step of the drag', async () => {
    const opened = await open(Editor);
    const { flow, steps } = opened;
    const before = opened.state();
    steps.length = 0;
    await flow.node('in').drag({ x: 220, y: 150 });
    expect(opened.node('in')).toMatchObject({ parentId: 'g', position: { x: 20, y: 50 } });
    expect(opened.place('in')).toEqual({ x: 220, y: 150 });
    expect(steps.filter(({ meta }) => meta.gesture === 'node-drag')).toHaveLength(1);
    // Its new parent was behind it.
    isSound(opened);
    await opened.undo();
    expect(opened.state()).toEqual(before);
    await opened.redo();
    expect(opened.node('in')).toMatchObject({ parentId: 'g', position: { x: 20, y: 50 } });
    isSound(opened);
  });

  it('leaves the group it is dragged out of, and goes to the one below when the inner one is left', async () => {
    const opened = await open(Editor);
    await opened.flow.node('c').drag({ x: -200, y: 0 });
    expect(opened.node('c')).toMatchObject({ parentId: 'g', position: { x: 70, y: 80 } });
    await opened.flow.node('c').drag({ x: 0, y: 400 });
    expect(opened.node('c')).toMatchObject({ position: { x: 270, y: 580 } });
    expect(opened.node('c')).not.toHaveProperty('parentId');
    // Beside every group nothing changes any more.
    await opened.flow.node('c').drag({ x: 0, y: 10 });
    expect(opened.node('c')).toMatchObject({ position: { x: 270, y: 590 } });
  });

  it('goes to the innermost group under its middle, and a group goes with what is in it', async () => {
    const opened = await open(Editor);
    await opened.flow.node('out').drag({ x: -330, y: 170 });
    expect(parentOf(opened, 'out')).toBe('h');
    const inside = opened.place('c');
    await opened.flow.node('h').drag({ x: 600, y: 0 });
    expect(parentOf(opened, 'h')).toBeUndefined();
    expect(parentOf(opened, 'c')).toBe('h');
    expect(opened.place('c')).toEqual({ x: (inside?.x ?? 0) + 600, y: inside?.y });
    await opened.flow.node('h').drag({ x: -600, y: 0 });
    expect(parentOf(opened, 'h')).toBe('g');
    isSound(opened);
  });

  it('is not taken in by a smaller group, a collapsed one, or one that is dragged itself', async () => {
    const opened = await open(Editor);
    // The large group over the small one, whose child is dragged along.
    await opened.flow.node('h').drag({ x: 600, y: 400 });
    await opened.flow.node('g').drag({ x: 510, y: 320 });
    expect([parentOf(opened, 'g'), parentOf(opened, 'h')]).toEqual([undefined, undefined]);
    await opened.run('group.collapse', { nodes: ['h'] });
    const at = opened.place('h') ?? { x: 0, y: 0 };
    await opened.run('group.dissolve', { nodes: ['g'] });
    await opened.flow.node('in').drag(at);
    expect(opened.place('in')).toEqual(at);
    expect(parentOf(opened, 'in')).toBeUndefined();
  });

  it('stays in a parent it must not leave, that grows with it, or that is no group', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.update((nodes) => [
        ...nodes.map((node) => (node.id === 'a' ? { ...node, expandParent: true } : node)),
        { id: 'plain', position: { x: 0, y: 800 }, width: 300, height: 100, data: {} },
        { id: 'part', parentId: 'plain', position: { x: 10, y: 10 }, data: {} },
      ]);
    });
    await opened.flow.node('b').drag({ x: 260, y: 0 });
    await opened.flow.node('b').drag({ x: 2000, y: 0 });
    expect(parentOf(opened, 'b')).toBe('g');
    await opened.flow.node('a').drag({ x: -100, y: -100 });
    expect(parentOf(opened, 'a')).toBe('g');
    expect(opened.place('a')).toEqual(opened.place('g'));
    await opened.flow.node('part').drag({ x: 300, y: -650 });
    expect(parentOf(opened, 'part')).toBe('plain');
  });

  it('keeps its place while its new parent moves and grows in the same step', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.update((nodes) => nodes.map((node) => (node.id === 'a' ? { ...node, expandParent: true } : node)));
    });
    opened.flow.runtime.selection.replace({ nodes: ['a', 'out'] });
    await opened.flow.settle();
    await opened.flow.node('out').drag({ x: -300, y: -40 });
    expect(opened.place('g')?.x).toBeLessThan(0);
    expect(opened.place('out')).toEqual({ x: 500, y: -40 });
    // The group has grown to the left and to the top only.
    expect(parentOf(opened, 'out')).toBe(undefined);
    await opened.flow.node('out').drag({ x: 0, y: 200 });
    expect(opened.place('out')).toEqual({ x: 500, y: 160 });
  });

  it('is one of several with another origin', async () => {
    const opened = await open(Editor, (page) => {
      page.origin.set([0.5, 1]);
    });
    opened.flow.runtime.selection.replace({ nodes: ['in', 'out'] });
    await opened.flow.settle();
    const before = places(opened);
    opened.steps.length = 0;
    await opened.flow.node('in').drag({ x: 100, y: -100 });
    expect(parentOf(opened, 'in')).toBe('g');
    expect(parentOf(opened, 'out')).toBeUndefined();
    expect(opened.place('in')?.x).toBeCloseTo((before.get('in')?.x ?? 0) + 100, 6);
    expect(opened.place('in')?.y).toBeCloseTo((before.get('in')?.y ?? 0) - 100, 6);
    expect(opened.steps.filter(({ meta }) => meta.gesture)).toHaveLength(1);
    expectSamePlaces(opened, before, ['in', 'out']);
  });

  it('stays as it is with groupOnDrop off, with the arrow keys, and when the drag is cancelled', async () => {
    const opened = await open(Editor);
    const { flow, page } = opened;
    const before = opened.state();
    flow.driver.down({ x: 75, y: 20 }, { on: flow.node('in').element });
    flow.driver.move({ x: 300, y: 200 });
    flow.driver.cancel();
    await flow.settle();
    expect(opened.state()).toEqual(before);
    flow.runtime.selection.replace({ nodes: ['in'] });
    await opened.run('selection.move', { x: 220, y: 150 });
    expect(opened.place('in')).toEqual({ x: 220, y: 150 });
    expect(parentOf(opened, 'in')).toBeUndefined();
    page.onDrop.set(false);
    await flow.settle();
    await flow.node('in').drag({ x: 10, y: 0 });
    expect(parentOf(opened, 'in')).toBeUndefined();
  });

  it('finds groups of the types the application names', async () => {
    const opened = await open(Editor, (page) => {
      page.types.set(['section', 'group']);
      page.nodes.update((nodes) => [
        { id: 's', type: 'section', position: { x: 0, y: 500 }, width: 400, height: 200, data: {} },
        ...nodes,
      ]);
    });
    vi.spyOn(console, 'warn').mockReturnValue();
    await opened.flow.node('in').drag({ x: 10, y: 520 });
    expect(parentOf(opened, 'in')).toBe('s');
    const id = await opened.run<string>('group.create', { nodes: ['out'] });
    expect(opened.node(id)?.type).toBe('section');
  });
});

describe('group.collapse and group.expand', () => {
  it('hides what is in the group, joins its edges to the group, and restores everything exactly', async () => {
    const opened = await open(Editor);
    const before = opened.state();
    opened.steps.length = 0;
    expect(await opened.run('group.collapse', { nodes: ['g'] })).toEqual(['g']);
    expect(opened.steps).toHaveLength(1);
    expect(opened.shown()).toEqual(['in', 'g', 'out']);
    expect(opened.lines()).toEqual(['in-g', 'g-out']);
    expect(opened.flow.edge('in-a').data()).toMatchObject({ source: 'in', target: 'g' });
    expect(opened.flow.runtime.edges.endpoints('in-a')).toBeDefined();
    expect(opened.node('g')).toMatchObject({ type: 'default', width: 150, height: 40 });
    expect(opened.root.querySelectorAll('.angular-flow__node')).toHaveLength(3);
    expect(await opened.run('group.collapse', { nodes: ['g'] })).toEqual([]);

    opened.steps.length = 0;
    expect(await opened.run('group.expand', { nodes: ['g'] })).toEqual(['g']);
    expect(opened.steps).toHaveLength(1);
    expect(opened.state()).toEqual(before);
    // To the letter: no field is left behind, not even one that is undefined.
    expect(JSON.stringify(opened.state())).toBe(JSON.stringify(before));
    expect(await opened.run('group.expand', { nodes: ['g'] })).toEqual([]);
  });

  it('survives saving and loading, and an expansion after that restores everything too', async () => {
    const first = await open(Editor);
    const before = first.state();
    await first.run('group.collapse', { nodes: ['h'] });
    await first.run('group.collapse', { nodes: ['g'] });
    const saved = JSON.stringify(first.state());
    first.fixture.destroy();
    TestBed.resetTestingModule();

    const { nodes, edges } = JSON.parse(saved) as ReturnType<typeof diagram>;
    const second = await open(Editor, (page) => {
      page.nodes.set(nodes);
      page.edges.set(edges);
    });
    expect(second.shown()).toEqual(['in', 'g', 'out']);
    expect(second.lines()).toEqual(['in-g', 'g-out']);
    await second.run('group.expand', { nodes: ['g'] });
    // The inner one is still collapsed.
    expect(second.shown()).toEqual(['in', 'g', 'a', 'b', 'h', 'out']);
    expect(second.lines()).toEqual(['in-a', 'a-b', 'b-h', 'h-out']);
    await second.run('group.expand', { nodes: ['h'] });
    expect(second.state()).toEqual(before);
  });

  it('collapses the outer one of several, shows an edge between two collapsed ones, and hides loops', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.update((nodes) => [
        ...nodes,
        { id: 'k', type: 'group', position: { x: 0, y: 600 }, width: 200, height: 100, data: {} },
        { id: 'd', parentId: 'k', position: { x: 10, y: 10 }, data: {} },
      ]);
      page.edges.update((edges) => [
        ...edges,
        { id: 'a-d', source: 'a', target: 'd' },
        { id: 'd-d', source: 'd', target: 'd' },
        { id: 'k-d', source: 'k', target: 'd', hidden: false },
      ]);
    });
    const before = opened.state();
    expect(await opened.run('group.collapse', { nodes: ['h', 'k', 'g'] })).toEqual(['g', 'k']);
    expect(opened.lines()).toEqual(['in-g', 'g-out', 'g-k']);
    expect(opened.edge('d-d')).toMatchObject({ source: 'd', target: 'd', hidden: true });
    await opened.run('group.expand', { nodes: ['g', 'k'] });
    expect(opened.state()).toEqual(before);
  });

  it('collapses what follows a node along the edges, also in a circle, and brings it along when it moves', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.set([
        { id: 'root', position: { x: 0, y: 0 }, data: {} },
        { id: 'r', position: { x: 100, y: 100.3 }, data: {} },
        { id: 'l1', position: { x: 0, y: 200 }, data: {} },
        { id: 'box', type: 'group', position: { x: 200, y: 200 }, width: 200, height: 100, data: {} },
        { id: 'l2', parentId: 'box', position: { x: 10, y: 10 }, data: {} },
        { id: 'far', position: { x: 600, y: 0 }, hidden: true, data: {} },
      ]);
      page.edges.set([
        { id: '1', source: 'root', target: 'r' },
        { id: '2', source: 'r', target: 'l1' },
        { id: '3', source: 'r', target: 'box' },
        { id: '4', source: 'l1', target: 'r' },
        { id: '5', source: 'root', target: 'l2' },
        { id: '6', source: 'l2', target: 'far' },
      ]);
    });
    const before = opened.state();
    await opened.run('group.collapse', { nodes: ['r'], by: 'children' });
    expect(opened.state()).toEqual(before);
    expect(await opened.run('group.collapse', { nodes: ['r'] })).toEqual(['r']);
    expect(opened.shown()).toEqual(['root', 'r']);
    expect(opened.lines()).toEqual(['root-r', 'root-r', 'r-far']);
    await opened.run('group.expand', { nodes: ['r'] });
    expect(opened.state()).toEqual(before);

    await opened.run('group.collapse', { nodes: ['r'] });
    await opened.flow.node('r').drag({ x: 30, y: 40 });
    await opened.run('group.expand', { nodes: ['r'] });
    expect(opened.place('l1')).toEqual({ x: 30, y: 240 });
    expect(opened.place('box')).toEqual({ x: 230, y: 240 });
    expect(opened.node('l2')?.position).toEqual({ x: 10, y: 10 });
    expect(opened.node('far')).toEqual(before.nodes.at(-1));
  });

  it('does not hide the group a node is in, and hides a collapsed node with what it hides', async () => {
    const opened = await open(Editor, (page) => {
      page.edges.update((edges) => [...edges, { id: 'out-g', source: 'out', target: 'g' }]);
    });
    const before = opened.state();
    // `c` leads to `out`, which leads to the group around `c`.
    await opened.run('group.collapse', { nodes: ['c'] });
    expect(opened.shown()).toEqual(['in', 'g', 'a', 'b', 'h', 'c']);
    expect(await opened.run('group.collapse', { nodes: ['a'] })).toEqual(['a']);
    expect(opened.shown()).toEqual(['in', 'g', 'a', 'h']);
    // An inner one that is hidden is left alone.
    expect(await opened.run('group.expand', { nodes: ['c'] })).toEqual([]);
    await opened.run('group.expand', { nodes: ['a'] });
    expect(opened.shown()).toEqual(['in', 'g', 'a', 'b', 'h', 'c']);
    await opened.run('group.expand', { nodes: ['c'] });
    expect(opened.state()).toEqual(before);
  });

  it('keeps the handles and what the application has hidden itself', async () => {
    const opened = await open(Editor, (page) => {
      page.nodes.update((nodes) => nodes.map((node) => (node.id === 'b' ? { ...node, hidden: true } : node)));
      page.edges.set([
        { id: '1', source: 'in', target: 'c', targetHandle: 'x' },
        { id: '2', source: 'a', sourceHandle: null, target: 'c', hidden: true },
        { id: '3', source: 'a', target: 'out', hidden: true, selected: true },
      ]);
    });
    vi.spyOn(console, 'warn').mockReturnValue();
    const before = opened.state();
    await opened.run('group.collapse', { nodes: ['g'] });
    expect(opened.edge('1')).toMatchObject({ target: 'g', targetHandle: null });
    expect(opened.edge('3')).toMatchObject({ source: 'g', hidden: true });
    await opened.run('group.expand', { nodes: ['g'] });
    expect(opened.state()).toEqual(before);
  });

  it('follows the options about the look, and leaves another type alone', async () => {
    const opened = await open(Editor, (page) => {
      page.size.set(null);
      page.type.set(null);
      page.nodes.update((nodes) => nodes.map((node) => (node.id === 'h' ? { ...node, type: 'output' } : node)));
    });
    const before = opened.state();
    await opened.run('group.collapse', { nodes: ['g'] });
    expect(opened.node('g')).toMatchObject({ type: 'group', width: 500, height: 300 });
    await opened.run('group.expand', { nodes: ['g'] });
    opened.page.size.set({ width: 90, height: 30 });
    opened.page.type.set('default');
    await opened.flow.settle();
    await opened.run('group.collapse', { nodes: ['h'] });
    expect(opened.node('h')).toMatchObject({ type: 'output', width: 90, height: 30 });
    await opened.run('group.expand', { nodes: ['h'] });
    expect(opened.state()).toEqual(before);
  });

  it('takes the hidden nodes and edges out of the selection', async () => {
    const opened = await open(Editor);
    const { selection } = opened.flow.runtime;
    selection.replace({ nodes: ['g', 'a'], edges: ['a-b', 'in-a'] });
    await opened.run('group.collapse');
    expect([selection.nodeIds(), selection.edgeIds()]).toEqual([['g'], ['in-a']]);
  });

  it('does nothing when an interceptor refuses', async () => {
    const opened = await open(Editor);
    const end = opened.flow.runtime.transactions.intercept(() => undefined);
    expect(await opened.run('group.collapse', { nodes: ['g'] })).toEqual([]);
    expect(await opened.run('group.create', { nodes: ['in'] })).toBeNull();
    expect(await opened.run('group.dissolve', { nodes: ['g'] })).toEqual([]);
    end();
    await opened.run('group.collapse', { nodes: ['g'] });
    opened.flow.runtime.transactions.intercept(() => undefined);
    expect(await opened.run('group.expand', { nodes: ['g'] })).toEqual([]);
  });
});

it('undo takes back each action, and redo brings it back', async () => {
  const opened = await open(Editor);
  const actions: [string, unknown][] = [
    ['group.create', { nodes: ['in', 'out'] }],
    ['group.collapse', { nodes: ['g'] }],
    ['group.expand', { nodes: ['g'] }],
    ['group.collapse', { nodes: ['c'], by: 'edges' }],
    ['group.dissolve', { nodes: ['g'] }],
  ];
  const states = [opened.state()];
  for (const [command, input] of actions) {
    await opened.run(command, input);
    states.push(opened.state());
  }
  expect(new Set(states.map((state) => JSON.stringify(state))).size).toBe(5);
  for (const state of states.slice(0, -1).reverse()) {
    await opened.undo();
    expect(opened.state()).toEqual(state);
  }
  for (const state of states.slice(1)) {
    await opened.redo();
    expect(opened.state()).toEqual(state);
  }
});
