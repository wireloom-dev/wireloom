import { reconnectEdge, type XYPosition } from '@wireloom/core';
import type { FlowHarness } from '@wireloom/primitives/testing';
import { AfterAnother, Editor, diagram, open } from './editable-edges-page.test-d';

const first = { x: 200, y: 100 };
const second = { x: 400, y: 200 };
const plus = ({ x, y }: XYPosition, by: Partial<XYPosition>): XYPosition => ({
  x: x + (by.x ?? 0),
  y: y + (by.y ?? 0),
});

const endsOf = ({ runtime }: FlowHarness) => {
  const ends = runtime.edges.endpoints('ab');
  if (!ends) throw new Error('The edge has no ends.');
  return ends;
};

describe('when a node moves', () => {
  it.each([
    ['the source', ['a'], [plus(first, { x: 30, y: -50 }), second]],
    ['the target', ['b'], [first, plus(second, { x: 30, y: -50 })]],
    ['both', ['a', 'b'], [plus(first, { x: 30, y: -50 }), plus(second, { x: 30, y: -50 })]],
    ['another node', ['c'], [first, second]],
  ])('a drag of %s takes the points that are nearer to it along, in one step', async (_, selected, expected) => {
    const { flow, points, steps, undo, path } = await open(Editor, (page) => {
      page.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: selected.includes(node.id) })));
    });
    await flow.node(selected[0] ?? '').drag({ x: 30, y: -50 });
    expect(points()).toEqual(expected);
    expect(steps).toHaveLength(1);
    // The line still begins and ends at the handles.
    const { sourceX, sourceY, targetX, targetY } = endsOf(flow);
    expect(path()).toMatch(
      new RegExp(`^M${String(sourceX)},${String(sourceY)} .* L${String(targetX)},${String(targetY)}$`),
    );
    await undo();
    expect(points()).toEqual([first, second]);
  });

  it('a node that is dragged past the points and back leaves them where they were', async () => {
    const { flow, driver, drawn, steps } = await open(Editor);
    const element = flow.node('a').element;
    driver.down({ x: 20, y: 20 }, { on: element });
    for (const at of [
      { x: 30, y: 20 },
      { x: 530, y: 320 },
      { x: 900, y: 500 },
      { x: 30, y: 20 },
    ]) {
      driver.move(at);
      await flow.settle();
    }
    // The drag began at the first of these places.
    expect(drawn()).toEqual([first, second]);
    driver.up();
    await flow.settle();
    expect(drawn()).toEqual([first, second]);
    // The kit has selected the node, and nothing else is there to undo for the edge.
    expect(steps[0]?.inverse.edgeChanges).toEqual([{ id: 'ab', type: 'select', selected: true }]);
  });

  it('a drag that is given up takes the points back too', async () => {
    const { flow, driver, drawn, points, steps } = await open(Editor);
    driver.down({ x: 20, y: 20 }, { on: flow.node('a').element });
    driver.move({ x: 90, y: 90 });
    driver.move({ x: 100, y: 90 });
    await flow.settle();
    expect(drawn()[0]).not.toEqual(first);
    driver.cancel();
    await flow.settle();
    expect(points()).toEqual([first, second]);
    expect(steps).toEqual([]);
  });

  it('a point that somebody else moves during a drag goes on from there', async () => {
    const { flow, driver, drawn, points, run } = await open(Editor);
    driver.down({ x: 20, y: 20 }, { on: flow.node('a').element });
    driver.move({ x: 30, y: 20 });
    driver.move({ x: 40, y: 20 });
    const x = drawn()[0]?.x ?? 0;
    await run('edgePoint.move', { edge: 'ab', index: 0, position: { x: 10, y: 60 } });
    driver.move({ x: 50, y: 20 });
    driver.up();
    await flow.settle();
    expect(x).toBeGreaterThan(200);
    expect(points()).toEqual([{ x: 20, y: 60 }, second]);
  });

  it('a layout, a parent that moves, and a node that gets another parent count as well', async () => {
    const { flow, points, undo } = await open(Editor, (page) => {
      page.nodes.update(([a, ...others]) => [
        { id: 'g', position: { x: -100, y: -100 }, width: 400, height: 300, data: {} },
        ...(a ? [{ ...a, parentId: 'g', position: { x: 100, y: 100 } }] : []),
        ...others,
      ]);
    });
    const { nodes, transactions } = flow.runtime;
    transactions.commit({
      nodeChanges: [
        { id: 'g', type: 'position', position: { x: -100, y: 0 } },
        { id: 'b', type: 'update', item: { position: { x: 640, y: 300 } } },
      ],
    });
    await flow.settle();
    expect(points()).toEqual([plus(first, { y: 100 }), plus(second, { x: 40 })]);
    await undo();
    expect(points()).toEqual([first, second]);

    // It stays on the screen, so the points stay.
    transactions.commit({
      nodeChanges: [{ id: 'a', type: 'replace', item: { id: 'a', position: { x: 0, y: 0 }, data: {} } }],
    });
    await flow.settle();
    expect(nodes.node('a')?.parentId).toBeUndefined();
    expect(points()).toEqual([first, second]);
  });

  it('nodes that are hidden take them along as well, as in a group that is collapsed and moved', async () => {
    const { flow, page, points } = await open(Editor, ({ nodes }) => {
      nodes.update((all) => [
        { id: 'g', position: { x: 0, y: 0 }, width: 800, height: 400, data: {} },
        ...all.map((node) => ({ ...node, parentId: 'g' })),
      ]);
    });
    const hide = async (hidden: boolean) => {
      page.nodes.update((all) => all.map((node) => (node.id === 'g' ? node : { ...node, hidden })));
      page.edges.update((all) => all.map((edge) => ({ ...edge, hidden })));
      await flow.settle();
    };
    await hide(true);
    const change = { id: 'g', type: 'position', position: { x: 50, y: 10 } } as const;
    flow.runtime.transactions.commit({ nodeChanges: [change] });
    await flow.settle();
    await hide(false);
    expect(points()).toEqual([plus(first, change.position), plus(second, change.position)]);
  });

  it('a node that somebody resizes takes them along as far as its handles go', async () => {
    const { flow, points } = await open(Editor);
    const { edges, transactions } = flow.runtime;
    const before = edges.endpoints('ab');
    transactions.commit({
      nodeChanges: [
        { id: 'a', type: 'dimensions', dimensions: { width: 250, height: 70 }, setAttributes: true },
        { id: 'c', type: 'dimensions', dimensions: { width: 250, height: 70 }, setAttributes: true },
      ],
    });
    await flow.settle();
    // The handle is in the middle of the bottom.
    expect(points()[0]?.x).toBeCloseTo(250, 5);
    expect(points()[0]?.y).toBeCloseTo(130, 0);
    expect(points()[1]).toEqual(second);
    expect(before?.sourceX).toBe(75);
    transactions.commit({ nodeChanges: [{ id: 'a', type: 'dimensions', dimensions: { width: 20, height: 20 } }] });
    await flow.settle();
    expect(points()[0]?.x).toBeCloseTo(250, 5);
  });

  it('the last one of the imports sees what other plugins make of a change', async () => {
    const { flow, points } = await open(AfterAnother);
    flow.runtime.transactions.commit({ nodeChanges: [{ id: 'a', type: 'position', position: { x: 10, y: 0 } }] });
    await flow.settle();
    expect(flow.runtime.nodes.node('a')?.position).toEqual({ x: 17, y: 0 });
    expect(points()).toEqual([plus(first, { x: 17 }), second]);
  });

  it('nothing is written for edges without points, of other types, or when the points come with the change', async () => {
    const { flow, edge, points } = await open(Editor, (page) => {
      page.edges.update((edges) =>
        edges.map((each) => (each.id === 'cb' ? { ...each, pathOptions: { points: [first] } } : each)),
      );
    });
    const { transactions } = flow.runtime;
    const step = transactions.commit({
      nodeChanges: [{ id: 'c', type: 'position', position: { x: 9, y: 9 } }],
    });
    expect(step?.edgeChanges).toEqual([]);
    expect(edge('cb')?.pathOptions?.points).toEqual([first]);
    transactions.commit({
      nodeChanges: [{ id: 'a', type: 'position', position: { x: 9, y: 9 } }],
      edgeChanges: [{ id: 'ab', type: 'update', item: { pathOptions: { points: [second] } } }],
    });
    await flow.settle();
    expect(points()).toEqual([second]);
  });

  it('what another participant does has the points in it, and is not touched', async () => {
    const { flow, points } = await open(Editor);
    flow.runtime.transactions.commit(
      { nodeChanges: [{ id: 'a', type: 'position', position: { x: 50, y: 50 } }] },
      { origin: 'remote' },
    );
    await flow.settle();
    expect(points()).toEqual([first, second]);
  });

  it('a selection and a removal are none of its business', async () => {
    const { flow, points, page } = await open(Editor);
    flow.runtime.selection.replace({ nodes: ['a'], edges: ['ab'] });
    await flow.runtime.deletion.deleteElements({ nodes: [{ id: 'c' }] });
    await flow.settle();
    expect(points()).toEqual([first, second]);
    await flow.runtime.deletion.deleteElements({ edges: [{ id: 'ab' }] });
    await flow.settle();
    expect(page.edges()).toEqual([]);
  });
});

describe('an edge that is reconnected', () => {
  const by = { x: -600, y: 0 };

  it('keeps its points, anchored to the new end, in one step', async () => {
    const { flow, page, points, steps, undo } = await open(Editor, ({ edges }) => {
      edges.update((all) => all.map((edge) => ({ ...edge, reconnectable: true })));
    });
    const anchor = flow.element.querySelector('[data-id="ab"] .angular-flow__edgeupdater-target');
    const target = flow.node('c').handle('target').element;
    if (!anchor) throw new Error('No anchor.');
    const { targetX, targetY } = endsOf(flow);
    flow.driver.down({ x: targetX, y: targetY }, { on: anchor });
    flow.driver.move({ x: targetX - 20, y: targetY }, { on: anchor });
    await flow.settle();
    // The controls make room for the connection line.
    expect(flow.element.querySelector('.wl-edge-point')).toBeNull();
    flow.driver.move({ x: 75, y: 300 }, { on: target });
    flow.driver.up({ on: target });
    await flow.settle();
    const reconnected = page
      .edges()
      .filter(({ target: end }) => end === 'c')
      .at(-1);
    expect(reconnected?.pathOptions?.points).toEqual([first, plus(second, by)]);
    expect(steps).toHaveLength(1);
    await undo();
    expect(points()).toEqual([first, second]);
    expect(page.edges()).toHaveLength(3);
  });

  it('through a change of its fields, or with another id, does the same', async () => {
    const { flow, points, page } = await open(Editor);
    const { edges } = flow.runtime;
    edges.updateEdge('ab', { target: 'c' });
    await flow.settle();
    expect(points()).toEqual([first, plus(second, by)]);
    edges.updateEdge('ab', { target: 'b' });
    await flow.settle();
    const [edge] = page.edges();
    if (!edge) throw new Error('No edge.');
    expect(points()).toEqual([first, second]);
    edges.setEdges((all) =>
      reconnectEdge(edge, { source: 'a', target: 'c', sourceHandle: null, targetHandle: null }, all),
    );
    await flow.settle();
    const made = page.edges().find(({ pathOptions }) => pathOptions?.points);
    expect(made?.id).not.toBe('ab');
    expect(made?.pathOptions?.points).toEqual([first, plus(second, by)]);
  });

  it('to a node nobody has measured keeps its points where they are', async () => {
    const { flow, points } = await open(Editor);
    flow.runtime.transactions.commit({
      nodeChanges: [{ id: 'new', type: 'add', item: { id: 'new', position: { x: 0, y: 900 }, data: {} } }],
      edgeChanges: [{ id: 'ab', type: 'update', item: { target: 'new' } }],
    });
    await flow.settle();
    expect(points()).toEqual([first, second]);
  });
});

it('the points are saved and loaded with the edge', async () => {
  const { page, path, flow } = await open(Editor);
  const before = path();
  const saved = JSON.stringify(page.edges());
  page.edges.set([]);
  await flow.settle();
  page.edges.set(JSON.parse(saved) as ReturnType<typeof diagram>['edges']);
  await flow.settle();
  expect(path()).toBe(before);
});
