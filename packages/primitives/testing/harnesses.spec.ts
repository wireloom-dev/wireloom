// The harnesses, on markup that has no class of the kit.
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConnectionMode } from '@wireloom/kernel';
import { WlFlow, provideFlowCommand, type BeforeConnect } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { describeDragging, openHeadlessPage } from './headless-page.test-d';

describeDragging();

describe('FlowHarness', () => {
  it('finds the parts of a flow by id, without a class of the kit', () => {
    const { flow } = openHeadlessPage();
    expect(flow.element.innerHTML).not.toContain('angular-flow__');
    expect(flow.nodeIds()).toEqual(['a', 'b', 'c']);
    expect(flow.nodes().map(({ id }) => id)).toEqual(['a', 'b', 'c']);
    expect(flow.edgeIds()).toEqual(['a-c']);
    expect(flow.edges().map(({ id }) => id)).toEqual(['a-c']);
    expect(flow.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(flow.element.id).toBe('plan');
  });

  it('says what there is when it does not find something', () => {
    const { flow } = openHeadlessPage();
    expect(() => flow.node('x')).toThrow('There is no node "x". There is a, b, c.');
    expect(() => flow.edge('x')).toThrow('There is no edge "x". There is a-c.');
    expect(() => flow.node('c').handle('source')).toThrow('There is no source handle without an id on node "c".');
    expect(() => flow.node('c').handle('source', 'x')).toThrow('There is no source handle "x" on node "c".');
  });

  it('needs the id of a flow when there are several', () => {
    @Component({ imports: [WlFlow], template: '<div wlFlow id="one"></div><div wlFlow id="two"></div>' })
    class Two {}
    @Component({ template: '' })
    class None {}
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Two);
    expect(() => FlowHarness.find(fixture)).toThrow('There are several flows: one, two.');
    expect(FlowHarness.find(fixture, 'two').element).toBe((fixture.nativeElement as HTMLElement).lastElementChild);
    expect(() => FlowHarness.find(fixture, 'three')).toThrow('There is no flow "three". There is one, two.');
    expect(() => FlowHarness.find(TestBed.createComponent(None))).toThrow('There is no flow in the fixture.');
  });

  it('finds a flow that is the component itself', () => {
    @Component({ hostDirectives: [WlFlow], template: '' })
    class Whole {}
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Whole);
    expect(FlowHarness.find(fixture).element).toBe(fixture.nativeElement);
  });

  it('pans, zooms, selects with a rectangle and presses keys', async () => {
    const { flow, page, names } = openHeadlessPage();
    await flow.pan({ x: 30, y: -20 });
    expect(flow.viewport()).toEqual({ x: 30, y: -20, zoom: 1 });
    await flow.zoom(2, { x: 0, y: 0 });
    expect(flow.viewport()).toMatchObject({ x: 30, y: -20 });
    expect(flow.viewport().zoom).toBeCloseTo(2);
    await flow.zoom(0.5, { x: 0, y: 0 });
    expect(names()).toEqual(['moved']);
    await flow.advance(150);
    expect(names()).toEqual(['moved', 'moved']);

    await flow.marquee({ x: 280, y: 80 }, { x: 520, y: 400 });
    expect(flow.nodes().map((node) => node.isSelected())).toEqual([false, true, true]);
    page.select.set(true);
    page.pan.set([2]);
    await flow.settle();
    await flow.marquee({ x: 170, y: -20 }, { x: -10, y: 60 });
    expect(flow.nodes().map((node) => node.isSelected())).toEqual([true, false, false]);
    // The button the flow pans with now.
    await flow.pan({ x: -30, y: 20 });
    expect(flow.viewport()).toMatchObject({ x: 0, y: 0 });
  });

  it('draws nothing without a key to draw with', async () => {
    const { flow, page } = openHeadlessPage();
    page.selectionKey.set(null);
    page.pan.set(false);
    await flow.settle();
    await flow.marquee({ x: -10, y: -10 }, { x: 600, y: 500 });
    await flow.pan({ x: 10, y: 10 });
    expect(flow.nodes().some((node) => node.isSelected())).toBe(false);
    expect(flow.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('refuses to move a clock that is not its own', async () => {
    TestBed.configureTestingModule({});
    @Component({ imports: [WlFlow], template: '<div wlFlow></div>' })
    class Plain {}
    const flow = FlowHarness.find(TestBed.createComponent(Plain));
    await expect(flow.advance(16)).rejects.toThrow('not a ManualClock');
  });
});

describe('NodeHarness', () => {
  it('reports where a node is and what it is', () => {
    const { flow } = openHeadlessPage();
    const node = flow.node('c');
    expect(node.data()).toMatchObject({ id: 'c', type: 'switch' });
    expect(node.position()).toEqual({ x: 300, y: 300 });
    expect(node.bounds()).toEqual({ x: 300, y: 300, width: 200, height: 90 });
    expect(node.isSelected()).toBe(false);
    expect(node.element.localName).toBe('section');
    expect(node.handles().map(({ type, id }) => [type, id])).toEqual([
      ['target', null],
      ['source', 'yes'],
      ['source', 'no'],
    ]);
  });

  it('clicks, double clicks, asks for the menu and points', async () => {
    const { flow, names } = openHeadlessPage();
    await flow.node('a').click();
    expect(flow.node('a').isSelected()).toBe(true);
    await flow.advance(1000);
    await flow.node('b').doubleClick();
    await flow.node('b').click(2);
    await flow.node('a').hover();
    await flow.node('b').hover();
    expect(names()).toEqual(['click', 'click', 'click', 'double', 'menu', 'enter', 'leave', 'enter']);
  });

  it('drags by the drag handle, on the grid, and whatever the threshold', async () => {
    const { flow, page } = openHeadlessPage();
    await flow.node('b').drag({ x: 10, y: 20 });
    expect(flow.node('b').position()).toEqual({ x: 310, y: 120 });
    for (const threshold of [0, 5]) {
      page.threshold.set(threshold);
      await flow.settle();
      await flow.node('a').dragTo({ x: threshold, y: 90 });
      expect(flow.node('a').position()).toEqual({ x: threshold, y: 90 });
    }
    page.snap.set(true);
    await flow.settle();
    await flow.node('a').dragTo({ x: 58, y: 92 });
    expect(flow.node('a').position()).toEqual({ x: 60, y: 90 });
  });

  it('drags by what the field dragHandle names, and not at all when the node is fixed', async () => {
    const { flow } = openHeadlessPage();
    flow.runtime.nodes.updateNode('c', { dragHandle: '.grip' });
    flow.runtime.nodes.updateNode('a', { draggable: false });
    await flow.settle();
    for (const node of flow.nodes()) await node.drag({ x: 10, y: 10 });
    expect(flow.node('c').position()).toEqual({ x: 310, y: 310 });
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
  });

  it('tells what to do about a node without a size', () => {
    const { flow } = openHeadlessPage();
    flow.runtime.nodes.addNodes({ id: 'new', position: { x: 0, y: 0 }, data: {} });
    expect(() => flow.node('new').bounds()).toThrow('Add provideWireloomTesting()');
    expect(() => flow.node('new').element).toThrow('The node "new" is not rendered.');
  });
});

describe('HandleHarness', () => {
  it('reports its side, its place and its edges', () => {
    const { flow } = openHeadlessPage();
    const target = flow.node('c').handle('target');
    expect([target.nodeId, target.type, target.id, target.side()]).toEqual(['c', 'target', null, 'left']);
    expect(target.position()).toEqual({ x: 300, y: 345 });
    expect(target.edgeIds()).toEqual(['a-c']);
    expect(target.isConnectable()).toBe(true);
    // Two on one side share it.
    expect(flow.node('c').handle('source', 'yes').position()).toEqual({ x: 500, y: 330 });
    expect(flow.node('c').handle('source', 'no').position()).toEqual({ x: 500, y: 360 });
  });

  it('connects by dragging, and by a click on each', async () => {
    const { flow, names } = openHeadlessPage();
    await flow.node('a').handle('source').connectTo(flow.node('b').handle('target'));
    await flow.node('c').handle('source', 'no').click();
    await flow.node('b').handle('target').click();
    expect(flow.edgeIds()).toEqual(['a-c', 'test-edge-1', 'test-edge-2']);
    expect(flow.edge('test-edge-2').data()).toMatchObject({ source: 'c', sourceHandle: 'no', target: 'b' });
    expect(flow.edge('test-edge-1').element.querySelector('path')?.getAttribute('d')).toMatch(/^M153,20/);
    expect(names().filter((name) => name === 'connect')).toHaveLength(2);
  });

  it('takes a handle of the other type in the loose mode, when the node has no such handle', async () => {
    const { flow, page } = openHeadlessPage();
    const toSource = { source: 'a', target: 'c', targetHandle: 'no' };
    await expect(flow.connect(toSource)).rejects.toThrow('There is no target handle "no" on node "c".');
    page.connectionMode.set(ConnectionMode.Loose);
    await flow.settle();
    await flow.connect(toSource);
    expect(flow.edge('test-edge-1').data()).toMatchObject(toSource);
    await expect(flow.connect({ source: 'a', target: 'c', targetHandle: 'maybe' })).rejects.toThrow(
      'There is no target handle "maybe" on node "c".',
    );
  });

  const guards: Record<string, BeforeConnect> = {
    'at once': () => false,
    later: () => Promise.resolve().then(() => Promise.resolve(false)),
  };
  it.each(Object.entries(guards))('leaves the edges alone when a guard refuses %s', async (_when, guard) => {
    const { flow, page, names } = openHeadlessPage();
    page.guard.set(guard);
    await flow.settle();
    await flow.connect({ source: 'a', target: 'b' });
    expect(flow.edgeIds()).toEqual(['a-c']);
    expect(names()).toEqual([]);
  });

  it('waits for a guard that agrees later', async () => {
    const { flow, page } = openHeadlessPage();
    page.guard.set((connection) => Promise.resolve().then(() => Promise.resolve({ ...connection, id: 'mine' })));
    await flow.settle();
    await flow.connect({ source: 'c', sourceHandle: 'yes', target: 'b' });
    expect(flow.edgeIds()).toEqual(['a-c', 'mine']);
    expect(flow.element.querySelectorAll('path')).toHaveLength(2);
  });
});

describe('EdgeHarness', () => {
  it('reports its ends and is clicked', async () => {
    const { flow, page } = openHeadlessPage();
    const edge = flow.edge('a-c');
    expect(edge.endpoints()).toMatchObject({ sourceX: 153, sourceY: 20, targetX: 297, targetY: 345 });
    expect([edge.data().source, edge.isSelected(), edge.element.localName]).toEqual(['a', false, 'g']);
    await edge.click();
    expect(edge.isSelected()).toBe(true);
    expect(page.events).toEqual([['edge', 'a-c']]);
  });
});

describe('delete()', () => {
  // WP-150 registers the real command. This one stands for it: it deletes what is selected.
  const deleteSelection = provideFlowCommand<undefined, Promise<void>>({
    id: 'selection.delete',
    execute: async () => {
      await Promise.resolve();
      deletions.forEach((run) => {
        run();
      });
    },
  });
  let deletions: (() => void)[] = [];

  it('deletes through the command of the library, a node with its edges', async () => {
    const { flow } = openHeadlessPage();
    const node = flow.node('a');
    await node.delete();
    expect([node.exists(), flow.nodeIds(), flow.edgeIds()]).toEqual([false, ['b', 'c'], []]);
  });

  it('selects the element alone and runs the command', async () => {
    TestBed.configureTestingModule({ providers: [deleteSelection] });
    const { flow } = openHeadlessPage();
    const { selection, nodes, edges } = flow.runtime;
    const seen: unknown[] = [];
    deletions = [
      () => {
        seen.push([selection.nodeIds(), selection.edgeIds()]);
        const [gone] = selection.nodeIds();
        nodes.setNodes((all) => all.filter(({ id }) => id !== gone));
        edges.setEdges((all) => all.filter(({ selected }) => !selected));
      },
    ];
    await flow.node('a').click();
    const node = flow.node('b');
    await node.delete();
    const edge = flow.edge('a-c');
    await edge.delete();
    expect(seen).toEqual([
      [['b'], []],
      [[], ['a-c']],
    ]);
    expect([node.exists(), edge.exists(), flow.nodeIds(), flow.edgeIds()]).toEqual([false, false, ['a', 'c'], []]);
    expect(flow.element.querySelectorAll('section')).toHaveLength(2);
    await expect(node.delete()).rejects.toThrow('There is no node "b".');
  });
});
