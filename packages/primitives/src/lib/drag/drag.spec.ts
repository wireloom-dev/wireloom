// Dragging without a browser: the sample driver, a clock moved by hand and the real states.
import { inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { moveNodes, type DragModifier, type Node } from '@wireloom/kernel';
import { provideWireloom, withDragModifiers, withGestures } from '../config';
import {
  FlowOptions,
  FlowTransactions,
  InteractionState,
  SelectionState,
  SpatialService,
  ViewportState,
} from '../contracts';
import { chainEdges, gridNodes, nestedNodes, paneTarget, provideFake, targetOf, testNode } from '../testing-internal';
import { carriedNodes } from '../utils/carried-nodes';
import { DragFlow } from './drag-flow';
import { at, createDragFlow, finger, onBox, onNode } from './drag-harness.test-d';

const three = (): Node[] => [testNode('a', 0, 0), testNode('b', 200, 100), testNode('c', 400, 200)];
const selected = { selected: true };

describe('dragging a node', () => {
  it.each([1, 0.5, 2])('follows the pointer by its delta divided by the zoom %d', (zoom) => {
    const { driver, position, viewport, state } = createDragFlow({ nodes: three() });
    void viewport.setViewport({ x: 30, y: 20, zoom });
    driver.down(at(300, 300), onNode('b'));
    // As upstream the node keeps its distance to the pointer from where the drag begins.
    driver.move(at(302, 300));
    expect(position('b')).toEqual(at(200, 100));
    driver.move(at(322, 340));
    expect(position('b')).toEqual(at(200 + 20 / zoom, 100 + 40 / zoom));
    expect(state.node('b')?.dragging).toBe(true);
    driver.up();
    expect(state.node('b')).toMatchObject({ position: at(200 + 20 / zoom, 100 + 40 / zoom), dragging: false });
    expect([position('a'), position('c')]).toEqual([at(0, 0), at(400, 200)]);
  });

  it('is a click up to the threshold, in screen pixels', () => {
    const flow = createDragFlow({ nodes: three(), options: { nodeDragThreshold: 10 } });
    const clicks: string[] = [];
    flow.pipeline.onTarget('node', 'click', ({ type }) => clicks.push(type));
    flow.driver.drag(at(0, 0), at(10, 0), onNode('a'));
    expect([flow.log, flow.committed, flow.position('a'), flow.selected()]).toEqual([[], [], at(0, 0), []]);
    expect(clicks).toEqual(['click']);
    flow.driver.drag(at(0, 0), at(20, 0), onNode('a'));
    expect(flow.log[0]).toBe('nodeDragStart');
    expect(clicks).toHaveLength(1);
  });

  it('starts at once without a threshold, and a press that does not move is a drag and a click', () => {
    const {
      driver,
      log,
      pipeline,
      selected: ids,
      position,
    } = createDragFlow({
      nodes: three(),
      options: { nodeDragThreshold: 0 },
    });
    const clicks: string[] = [];
    pipeline.onTarget('node', 'click', ({ type }) => clicks.push(type));
    driver.down(at(10, 10), onNode('a'));
    driver.up();
    expect([log, clicks, ids()]).toEqual([['nodeDragStart', 'nodeDragStop'], ['click'], ['a']]);
    driver.down(at(10, 10), onNode('a'));
    driver.move(at(10.5, 10));
    expect(position('a')).toEqual(at(0.5, 0));
    driver.move(at(40, 30));
    expect(position('a')).toEqual(at(30, 20));
  });

  it('is still a click when it moved nothing', () => {
    const flow = createDragFlow({ nodes: three(), options: { snapToGrid: true, snapGrid: [40, 40] } });
    const clicks: string[] = [];
    flow.pipeline.onTarget('node', 'click', ({ part }) => clicks.push(part.kind));
    flow.driver.drag(at(0, 0), at(5, 3), onNode('a'));
    expect([flow.log.at(-1), clicks, flow.position('a')]).toEqual(['nodeDragStop', ['node'], at(0, 0)]);
    // There and back is a move.
    flow.driver.down(at(0, 0), onNode('a'));
    flow.driver.move(at(50, 0));
    flow.driver.move(at(100, 0));
    flow.driver.move(at(50, 0));
    flow.driver.up();
    expect([clicks, flow.position('a')]).toEqual([['node'], at(0, 0)]);
    // The box around the selection moved nothing either, but as upstream that is no click on a node.
    flow.driver.drag(at(0, 0), at(5, 3), onBox);
    expect(clicks).toEqual(['node']);
  });

  it('is seen by the state of the interaction', () => {
    const { driver, injector } = createDragFlow({ nodes: three() });
    const { active, dragging } = injector.get(InteractionState);
    driver.down(at(0, 0), onNode('a'));
    expect(dragging()).toBe(false);
    driver.move(at(9, 0));
    expect([active(), dragging()]).toEqual([['node-drag'], true]);
    driver.up();
    expect(dragging()).toBe(false);
  });

  it('can be taken out by name', () => {
    const providers = [provideWireloom(withGestures({ remove: 'node-drag' }))];
    TestBed.configureTestingModule({ providers });
    const { driver, log } = createDragFlow({ nodes: three() });
    driver.drag(at(0, 0), at(50, 0), onNode('a'));
    expect(log).toEqual([]);
  });
});

describe('what the start of a drag selects', () => {
  const nodes = () => [testNode('a', 0, 0), testNode('b', 200, 0, selected), testNode('c', 400, 0, selected)];
  const edges = [{ id: 'e', source: 'a', target: 'b', selected: true }];

  it('is the pressed node, which then moves alone', () => {
    const flow = createDragFlow({ nodes: nodes(), edges });
    flow.driver.down(at(0, 0), onNode('a'));
    expect(flow.selected()).toEqual(['b', 'c']);
    flow.driver.move(at(5, 0));
    expect([flow.selected(), flow.edges.selectedIds()]).toEqual([['a'], []]);
    flow.driver.move(at(25, 0));
    flow.driver.up();
    expect([flow.position('a'), flow.position('b')]).toEqual([at(20, 0), at(200, 0)]);
  });

  it.each([
    ['with selectNodesOnDrag off', { selectNodesOnDrag: false }, {}],
    ['for a node that cannot be selected', {}, { selectable: false }],
    ['when nothing can be selected', { elementsSelectable: false }, {}],
  ])('is nothing %s, and the selection is cleared', (_, options, fields) => {
    const [a = testNode('a', 0, 0), ...others] = nodes();
    const flow = createDragFlow({ nodes: [{ ...a, ...fields }, ...others], options });
    flow.driver.drag(at(0, 0), at(40, 0), onNode('a'), 2);
    expect(flow.selected()).toEqual([]);
    expect([flow.position('a'), flow.position('b')]).toEqual([at(20, 0), at(200, 0)]);
  });

  it('keeps the selection with the multi-selection key, and takes it along', () => {
    const flow = createDragFlow({ nodes: nodes(), options: { selectNodesOnDrag: false } });
    flow.keys.set(['multi-selection']);
    flow.driver.drag(at(0, 0), at(40, 0), onNode('a'), 2);
    expect(flow.selected()).toEqual(['b', 'c']);
    expect([flow.position('a'), flow.position('b')]).toEqual([at(20, 0), at(220, 0)]);
  });

  it('hides the box around the selection, as a click on the node does', () => {
    const calls: boolean[] = [];
    const box = provideFake(SelectionState, { boxActive: signal(true), setBoxActive: (on) => calls.push(on) });
    const drag = (options: object): void => {
      createDragFlow({ nodes: nodes(), options, providers: [box] }).driver.drag(at(0, 0), at(9, 0), onNode('b'));
    };
    drag({ selectNodesOnDrag: false });
    expect(calls).toEqual([]);
    drag({});
    expect(calls).toEqual([false]);
  });
});

describe('dragging a selection', () => {
  it('moves every selected node by the same delta, and the ones that cannot be dragged stay', () => {
    const flow = createDragFlow({
      nodes: [
        testNode('a', 0, 0, selected),
        testNode('b', 200, 100, selected),
        testNode('fixed', 300, 0, { ...selected, draggable: false }),
        testNode('c', 400, 200),
      ],
    });
    flow.driver.down(at(0, 0), onNode('b'));
    flow.driver.move(at(2, 0));
    flow.driver.move(at(32, 10));
    flow.driver.up();
    expect(['a', 'b', 'fixed', 'c'].map(flow.position)).toEqual([at(30, 10), at(230, 110), at(300, 0), at(400, 200)]);
    expect(flow.log).not.toContain('selectionDragStart');
    expect(flow.payloads[0]).toMatchObject({ node: { id: 'b' }, nodes: [{ id: 'a' }, { id: 'b' }] });
  });

  it('moves a child with its selected ancestor and not a second time', () => {
    const nodes = nestedNodes().map((node) => (['group', 'a1'].includes(node.id) ? { ...node, ...selected } : node));
    const flow = createDragFlow({ nodes });
    flow.driver.down(at(0, 0), onBox);
    flow.driver.move(at(2, 0));
    flow.driver.move(at(52, 0));
    flow.driver.up();
    expect([flow.position('group'), flow.position('a1')]).toEqual([at(150, 100), at(10, 10)]);
  });

  it('by its box tells of both, with the first node of the flow', () => {
    const flow = createDragFlow({ nodes: three() });
    // The order of selecting is not the order of the flow.
    for (const id of ['c', 'a']) flow.state.updateNode(id, selected);
    flow.committed.length = 0;
    flow.driver.down(at(0, 0), onBox);
    flow.driver.move(at(2, 0));
    flow.driver.move(at(22, 0));
    flow.driver.up();
    expect(flow.log).toEqual([
      'nodeDragStart',
      'selectionDragStart',
      'nodeDrag',
      'selectionDrag',
      'nodeDragStop',
      'selectionDragStop',
    ]);
    const nodes = [{ id: 'a' }, { id: 'c' }];
    expect(flow.payloads[0]).toMatchObject({ node: { id: 'a' }, nodes });
    expect(flow.payloads[1]).toMatchObject({ nodes });
    expect(flow.payloads[1]).not.toHaveProperty('node');
    expect([flow.position('a'), flow.position('c'), flow.selected()]).toEqual([at(20, 0), at(420, 200), ['c', 'a']]);
    expect(flow.committed).toHaveLength(1);
    expect(flow.committed[0]?.meta).toMatchObject({ origin: 'user', gesture: 'selection-drag' });
  });

  it('does nothing when nothing in the box can be dragged', () => {
    const flow = createDragFlow({ nodes: [testNode('a', 0, 0, selected)], options: { nodesDraggable: false } });
    flow.driver.drag(at(0, 0), at(50, 0), onBox);
    expect([flow.log, flow.committed, flow.position('a')]).toEqual([[], [], at(0, 0)]);
    expect(flow.injector.get(FlowTransactions).isLive('a')).toBe(false);
  });
});

describe('fingers and pens', () => {
  it.each(['touch', 'pen'] as const)('a %s drags like a mouse, and does not pan', (pointerType) => {
    const { driver, position, viewport } = createDragFlow({ nodes: three() });
    driver.down(at(0, 0), onNode('a'), { pointerType });
    driver.move(at(2, 0), undefined, { pointerType });
    driver.move(at(22, 0), undefined, { pointerType });
    driver.up(undefined, { pointerType });
    expect([position('a'), viewport.viewport()]).toEqual([at(20, 0), { x: 0, y: 0, zoom: 1 }]);
  });

  it('two fingers drag two nodes', () => {
    const flow = createDragFlow({ nodes: three() });
    const { driver } = flow;
    // With the key the second one would take the first node along.
    flow.keys.set(['multi-selection']);
    driver.down(at(0, 0), onNode('a'), finger(0));
    driver.move(at(2, 0), onNode('a'), finger(0));
    driver.down(at(200, 100), onNode('b'), finger(1));
    driver.move(at(202, 100), onNode('b'), finger(1));
    driver.move(at(12, 0), onNode('a'), finger(0));
    driver.move(at(202, 150), onNode('b'), finger(1));
    driver.up(onNode('a'), finger(0));
    driver.move(at(202, 160), onNode('b'), finger(1));
    driver.up(onNode('b'), finger(1));
    expect([flow.position('a'), flow.position('b')]).toEqual([at(10, 0), at(200, 160)]);
    expect(flow.log.filter((name) => name === 'nodeDragStop')).toHaveLength(2);
    expect(flow.committed).toHaveLength(2);
    driver.drag(at(0, 0), at(20, 0), onNode('a'), 2);
    expect(flow.position('a')).toEqual(at(20, 0));
  });

  it('a second finger on the same node or on nothing leaves the drag alone', () => {
    const { driver, position, log } = createDragFlow({ nodes: three(), options: { zoomOnPinch: false } });
    driver.down(at(0, 0), onNode('a'), finger(0));
    driver.move(at(2, 0), onNode('a'), finger(0));
    for (const target of [onNode('a'), paneTarget]) {
      driver.down(at(50, 0), target, finger(1));
      driver.move(at(90, 90), target, finger(1));
      driver.up(target, finger(1));
    }
    driver.move(at(12, 0), onNode('a'), finger(0));
    driver.up(onNode('a'), finger(0));
    expect(position('a')).toEqual(at(10, 0));
    expect(log).toEqual(['nodeDragStart', 'nodeDrag', 'nodeDragStop']);
  });

  it('a pinch takes the finger, and the node stays where it has been dragged to', () => {
    const { driver, position, log, viewport, committed, state } = createDragFlow({ nodes: three() });
    driver.down(at(0, 0), onNode('a'), finger(0));
    driver.move(at(2, 0), onNode('a'), finger(0));
    driver.move(at(12, 0), onNode('a'), finger(0));
    driver.down(at(300, 0), paneTarget, finger(1));
    expect(log).toEqual(['nodeDragStart', 'nodeDrag', 'nodeDragStop']);
    driver.move(at(500, 0), paneTarget, finger(1));
    expect(viewport.viewport().zoom).toBeGreaterThan(1);
    expect(state.node('a')).toMatchObject({ position: at(10, 0), dragging: false });
    expect([position('b'), committed.length]).toEqual([at(200, 100), 1]);
  });
});

describe('what can be dragged', () => {
  it.each([
    [undefined, true, true],
    [undefined, false, false],
    [true, false, true],
    [false, true, false],
  ])('draggable %s in a flow with nodesDraggable %s: %s', (draggable, nodesDraggable, moves) => {
    const node = testNode('a', 0, 0, draggable === undefined ? {} : { draggable });
    const { driver, log } = createDragFlow({ nodes: [node], options: { nodesDraggable } });
    driver.drag(at(0, 0), at(50, 0), onNode('a'));
    expect(log.length > 0).toBe(moves);
  });

  it('is not a node behind the boundary "nodrag", one without a node, or one pressed with another button', () => {
    const { driver, log } = createDragFlow({ nodes: three() });
    driver.drag(at(0, 0), at(50, 0), onNode('a', { boundaries: ['nodrag'] }));
    driver.drag(at(0, 0), at(50, 0), onNode('nobody'));
    driver.drag(at(0, 0), at(50, 0), targetOf({ kind: 'edge', id: 'e' }));
    driver.down(at(0, 0), onNode('a'), { button: 2 });
    driver.move(at(50, 0));
    driver.up();
    expect(log).toEqual([]);
  });

  it('is the part the selector dragHandle names', () => {
    const { driver, log } = createDragFlow({ nodes: [testNode('a', 0, 0, { dragHandle: '.grip' })] });
    const target = onNode('a');
    driver.drag(at(0, 0), at(50, 0), target);
    expect(log).toEqual([]);
    driver.drag(at(0, 0), at(50, 0), { ...target, matches: (selector) => selector === '.grip' });
    expect(log).toContain('nodeDragStop');
  });
});

describe('where a dragged node lands', () => {
  it('is on the grid, 15 by 15 by default', () => {
    const { driver, position } = createDragFlow({ nodes: [testNode('a', 7, 0)], options: { snapToGrid: true } });
    driver.down(at(1, 1), onNode('a'));
    driver.move(at(5, 5));
    driver.move(at(40, 25));
    expect(position('a')).toEqual(at(45, 15));
  });

  it('keeps the distances of several nodes', () => {
    const nodes = [testNode('b', 7, 3, selected), testNode('a', 101, 50, selected)];
    const flow = createDragFlow({ nodes, options: { snapToGrid: true, snapGrid: [20, 20] } });
    flow.driver.drag(at(1, 1), at(61, 41), onNode('a'), 6);
    expect(flow.position('b')).toEqual(at(60, 40));
    expect(flow.position('a')).toEqual(at(154, 87));
  });

  it('is inside the extent of the flow and of the node', () => {
    const nodes = [testNode('a', 0, 0), testNode('b', 0, 100, { extent: [[0, 100], [150, 200]] })]; // prettier-ignore
    const { driver, position } = createDragFlow({ nodes, options: { nodeExtent: [[-50, -50], [500, 500]] } }); // prettier-ignore
    driver.drag(at(0, 0), at(900, -900), onNode('a'));
    expect(position('a')).toEqual(at(400, -50));
    driver.drag(at(0, 0), at(900, 900), onNode('b'));
    expect(position('b')).toEqual(at(50, 160));
  });

  it('is inside the parent with the extent "parent"', () => {
    const { driver, position } = createDragFlow({ nodes: nestedNodes() });
    driver.drag(at(0, 0), at(900, 900), onNode('b'));
    // The group is 400 by 300, the child 100 by 40.
    expect(position('b')).toEqual(at(300, 260));
  });

  it('never rewrites the position of the application outside of a drag', () => {
    const outside = testNode('a', -900, 0);
    const { state, written } = createDragFlow({ nodes: [outside], options: { nodeExtent: [[0, 0], [500, 500]] } }); // prettier-ignore
    expect(state.geometry('a')?.positionAbsolute).toEqual(at(0, 0));
    expect([state.node('a'), written]).toEqual([outside, []]);
  });

  it('grows the parent with expandParent, whose other children stay in place', () => {
    const nodes = nestedNodes().map((node) => (node.id === 'a' ? { ...node, expandParent: true } : node));
    const flow = createDragFlow({ nodes });
    const placeOf = (id: string) => flow.state.geometry(id)?.positionAbsolute;
    const before = placeOf('b');
    flow.driver.down(at(300, 300), onNode('a'));
    flow.driver.move(at(302, 300));
    flow.driver.move(at(202, 300));
    // 20 to the left of the parent is 80 too far.
    expect(flow.state.node('group')).toMatchObject({ position: at(20, 100), width: 480 });
    expect([placeOf('b'), flow.position('a')]).toEqual([before, at(0, 20)]);
    flow.driver.cancel();
    expect(flow.state.list()).toEqual(nodes);
  });
});

describe('the canvas during a drag', () => {
  const corner = { nodes: [testNode('a', 100, 100)] };

  it('moves at the edge, frame by frame, with the node under the pointer', () => {
    const { driver, clock, frame, viewport, position, log } = createDragFlow(corner);
    driver.down(at(110, 110), onNode('a'));
    // The sample that begins the drag does not pan, as upstream.
    driver.move(at(795, 110));
    expect(clock.scheduled).toBe(1);
    frame();
    expect(viewport.viewport().x).toBe(0);
    driver.move(at(796, 110));
    const start = position('a')?.x ?? NaN;
    frame();
    const speed = -viewport.viewport().x;
    expect(speed).toBeGreaterThan(0);
    expect(speed).toBeLessThanOrEqual(15);
    frame();
    expect(viewport.viewport()).toEqual({ x: -2 * speed, y: 0, zoom: 1 });
    expect(position('a')?.x).toBeCloseTo(start + 2 * speed, 9);
    expect(log.at(-1)).toBe('nodeDrag');
    driver.up();
    for (let i = 0; i < 10; i++) frame();
    expect(viewport.viewport().x).toBe(-2 * speed);
    expect(clock.scheduled).toBe(0);
  });

  it('has moved for every frame before the next sample and the release', () => {
    const { driver, clock, viewport, position } = createDragFlow(corner);
    driver.down(at(110, 110), onNode('a'));
    driver.move(at(400, 110));
    driver.move(at(800, 110));
    // Two frames in which no effect has run yet.
    clock.tick();
    clock.tick();
    driver.move(at(400, 110));
    expect(viewport.viewport().x).toBe(-30);
    expect(position('a')).toEqual(at(130, 100));
    driver.move(at(800, 110));
    clock.tick();
    driver.up();
    expect(viewport.viewport().x).toBe(-45);
    expect(position('a')).toEqual(at(545, 100));
  });

  it('moves as fast as autoPanSpeed, and not at all without autoPanOnNodeDrag', () => {
    const pan = (options: object): number => {
      const { driver, frame, viewport } = createDragFlow({ ...corner, options });
      driver.down(at(110, 110), onNode('a'));
      driver.move(at(400, 110));
      driver.move(at(800, 110));
      frame();
      return -viewport.viewport().x;
    };
    expect(pan({ autoPanSpeed: 30 })).toBeCloseTo(2 * pan({}), 9);
    expect(pan({ autoPanOnNodeDrag: false })).toBeCloseTo(0, 9);
  });

  it('stops when the pointer comes back, and when the drag is cancelled', () => {
    const { driver, clock, frame, viewport, position } = createDragFlow(corner);
    const far = (): void => {
      driver.down(at(110, 110), onNode('a'));
      driver.move(at(400, 110));
      driver.move(at(799, 110));
      frame();
    };
    const expectStill = (): void => {
      const { x } = viewport.viewport();
      for (let i = 0; i < 10; i++) frame();
      expect(viewport.viewport().x).toBe(x);
      expect(clock.scheduled).toBe(0);
    };
    far();
    driver.move(at(400, 110));
    frame();
    expectStill();
    driver.move(at(799, 110));
    frame();
    driver.cancel();
    expect(position('a')).toEqual(at(100, 100));
    expectStill();
  });

  it('moves only where a child can still go', () => {
    const nodes = [
      testNode('parent', 0, 0, { width: 300, height: 5000 }),
      testNode('child', 10, 10, { parentId: 'parent', extent: 'parent' }),
    ];
    const { driver, frame, viewport } = createDragFlow({ nodes });
    driver.down(at(20, 20), onNode('child'));
    driver.move(at(400, 300));
    driver.move(at(799, 599));
    for (let i = 0; i < 10; i++) frame();
    expect(viewport.viewport().x).toBe(0);
    expect(viewport.viewport().y).toBeLessThan(0);
  });

  it('stands still when the dragged node is gone, and nothing tells of a stop', () => {
    const { driver, clock, frame, viewport, state, log, injector, committed } = createDragFlow({
      nodes: [testNode('a', 100, 100, selected), testNode('b', 200, 100, selected)],
    });
    driver.down(at(110, 110), onNode('a'));
    driver.move(at(400, 110));
    driver.move(at(799, 110));
    frame();
    const place = state.node('b')?.position;
    injector.get(FlowTransactions).commit({ nodeChanges: [{ type: 'remove', id: 'a' }] });
    const before = viewport.viewport().x;
    for (let i = 0; i < 10; i++) frame();
    expect(viewport.viewport().x).toBe(before);
    expect([clock.scheduled, log.includes('nodeDragStop')]).toEqual([0, false]);
    expect(state.node('b')).toMatchObject({ position: place, dragging: false });
    expect(committed).toHaveLength(2);
    driver.move(at(400, 300));
    driver.up();
    expect(state.node('b')?.position).toEqual(place);
  });

  it('keeps the node under the pointer when something else moves it', () => {
    const { driver, viewport, position } = createDragFlow(corner);
    driver.down(at(110, 110), onNode('a'));
    driver.move(at(120, 110));
    viewport.panBy(at(-40, 10));
    TestBed.tick();
    expect(position('a')).toEqual(at(140, 90));
    void viewport.setViewport({ x: 0, y: 0, zoom: 2 });
    TestBed.tick();
    expect(position('a')).toEqual(at(40, 45));
    driver.up();
    void viewport.setViewport({ x: 5, y: 5, zoom: 1 });
    TestBed.tick();
    expect(position('a')).toEqual(at(40, 45));
  });

  it('is zoomed by the wheel without ending the drag', () => {
    const { driver, viewport, log } = createDragFlow(corner);
    driver.down(at(110, 110), onNode('a'));
    driver.move(at(120, 110));
    driver.wheel({ y: -100 }, at(120, 110), onNode('a'));
    expect(viewport.viewport().zoom).toBeGreaterThan(1);
    driver.move(at(130, 110));
    driver.up();
    expect(log.at(-1)).toBe('nodeDragStop');
  });
});

describe('modifiers of the application', () => {
  it('run in order, after the grid and before the extents, in the injection context of the flow', () => {
    const seen: unknown[] = [];
    const shift =
      (x: number): DragModifier =>
      (positions, { startPositions, pointer }) => {
        const [first] = positions.values();
        seen.push([first?.x, startPositions.get('a')?.x, pointer?.x, inject(ViewportState).viewport().zoom]);
        return new Map(Array.from(positions, ([id, position]) => [id, { ...position, x: position.x * 2 + x }]));
      };
    const providers = [provideWireloom(withDragModifiers(shift(1), shift(3)))];
    TestBed.configureTestingModule({ providers });
    const options = { snapToGrid: true, snapGrid: [10, 10] as [number, number], nodeExtent: [[0, 0], [250, 250]] as never }; // prettier-ignore
    const { driver, position } = createDragFlow({ nodes: [testNode('a', 0, 0)], options });
    driver.down(at(0, 0), onNode('a'));
    driver.move(at(2, 0));
    seen.length = 0;
    driver.move(at(24, 0));
    expect(seen).toEqual([
      [20, 0, 24, 1],
      [41, 0, 24, 1],
    ]);
    expect(position('a')).toEqual(at(85, 0));
    driver.move(at(100, 0));
    expect(position('a')).toEqual(at(150, 0));
  });

  it('apply to a move without a pointer that takes the same context', () => {
    const lock: DragModifier = (positions, { startPositions }) =>
      new Map(Array.from(positions, ([id, { x }]) => [id, { x, y: startPositions.get(id)?.y ?? 0 }]));
    TestBed.configureTestingModule({ providers: [provideWireloom(withDragModifiers(lock))] });
    const { injector } = createDragFlow({ nodes: three() });
    const [change] = moveNodes(['b'], at(5, 5), injector.get(DragFlow).context());
    expect(change).toMatchObject({ id: 'b', position: at(205, 100) });
  });
});

describe('the events of a drag', () => {
  it('start once, move and stop once, with the sample, the node and all dragged nodes', () => {
    const flow = createDragFlow({ nodes: three() });
    const event = new MouseEvent('pointermove');
    const states: unknown[] = [];
    flow.events.on('nodeDragStop', () => states.push([flow.array()[0]?.position, flow.committed.length]));
    flow.driver.down(at(0, 0), onNode('a'));
    flow.driver.move(at(2, 0), onNode('a'), { event });
    expect(flow.log).toEqual(['nodeDragStart']);
    flow.driver.move(at(12, 0));
    flow.driver.move(at(22, 0));
    flow.driver.up();
    expect(flow.log).toEqual(['nodeDragStart', 'nodeDrag', 'nodeDrag', 'nodeDragStop']);
    const node = { id: 'a', position: at(10, 0), dragging: true, data: { label: 'a' } };
    expect(flow.payloads[0]?.event).toBe(event);
    expect(flow.payloads[1]).toMatchObject({ node, nodes: [node] });
    expect(flow.payloads[3]).toMatchObject({ node: { position: at(20, 0), dragging: false } });
    // Whoever saves the flow now has the array of the application up to date.
    expect(states).toEqual([[at(20, 0), 1]]);
  });

  it('go no further when a handler ends the drag', () => {
    const flow = createDragFlow({ nodes: [testNode('a', 0, 0, selected)] });
    flow.events.on('nodeDrag', () => {
      flow.driver.cancel();
    });
    flow.driver.down(at(0, 0), onBox);
    flow.driver.move(at(2, 0));
    flow.driver.move(at(12, 0));
    expect(flow.log).toEqual(['nodeDragStart', 'selectionDragStart', 'nodeDrag']);
    expect([flow.position('a'), flow.committed]).toEqual([at(0, 0), []]);
  });
});

describe('a drag is one transaction', () => {
  it('by the user, whose inverse restores every start position and the selection', () => {
    const nodes = [testNode('a', 0, 0, selected), testNode('b', 200, 100, selected), testNode('c', 400, 0)];
    const flow = createDragFlow({ nodes });
    flow.driver.drag(at(0, 0), at(100, 50), onNode('a'), 40);
    expect(flow.committed).toHaveLength(1);
    const [committed] = flow.committed;
    expect(committed?.meta).toMatchObject({ origin: 'user', gesture: 'node-drag' });
    if (committed) flow.injector.get(FlowTransactions).commit(committed.inverse, { origin: 'history' });
    expect(flow.state.list()).toEqual(nodes);

    flow.committed.length = 0;
    flow.driver.drag(at(0, 0), at(100, 50), onNode('c'), 4);
    expect([flow.committed.length, flow.selected()]).toEqual([1, ['c']]);
    const [second] = flow.committed;
    if (second) flow.injector.get(FlowTransactions).commit(second.inverse, { origin: 'history' });
    expect(flow.state.list()).toEqual(nodes);
  });

  it('that writes the array once per frame, and once at the end', () => {
    const { driver, clock, written, array } = createDragFlow({ nodes: three() });
    driver.down(at(100, 100), onNode('a'));
    for (let x = 1; x <= 10; x++) driver.move(at(100 + 10 * x, 100));
    expect(written).toHaveLength(0);
    clock.tick();
    expect(written).toHaveLength(1);
    for (let x = 1; x <= 10; x++) driver.move(at(200 + 10 * x, 100));
    clock.tick();
    expect(written).toHaveLength(2);
    driver.up();
    expect(written).toHaveLength(3);
    clock.advance(100);
    expect(written).toHaveLength(3);
    expect(array()[0]).toMatchObject({ position: at(190, 0), dragging: false });
  });

  it('that is taken back when the gesture is cancelled', () => {
    const nodes = [testNode('a', 0, 0), testNode('b', 200, 100, selected)];
    const { driver, state, committed, log, injector } = createDragFlow({ nodes });
    driver.down(at(0, 0), onNode('a'));
    driver.move(at(2, 0));
    driver.move(at(200, 200));
    driver.cancel();
    expect(state.list()).toEqual(nodes);
    expect([committed, log.includes('nodeDragStop')]).toEqual([[], false]);
    expect(injector.get(FlowTransactions).isLive('a')).toBe(false);
  });

  it('that keeps what it did to the others when the pressed node is removed', () => {
    const flow = createDragFlow({ nodes: [testNode('a', 0, 0, selected), testNode('b', 200, 100, selected)] });
    flow.driver.down(at(100, 100), onNode('a'));
    flow.driver.move(at(102, 100));
    flow.driver.move(at(122, 100));
    flow.injector.get(FlowTransactions).commit({ nodeChanges: [{ type: 'remove', id: 'a' }] });
    // The pipeline does this when the element of the node goes.
    flow.driver.cancel();
    expect(flow.state.node('b')).toMatchObject({ position: at(220, 100), dragging: false });
    expect(flow.log).toEqual(['nodeDragStart', 'nodeDrag']);
    expect(flow.injector.get(FlowTransactions).isLive('b')).toBe(false);
  });

  it('that a controlled flow only proposes', () => {
    const { driver, position, log, events } = createDragFlow({ nodes: three(), options: { controlled: true } });
    const proposed: unknown[] = [];
    events.on('nodeChanges', (changes) => proposed.push(...changes.toArray()));
    driver.down(at(0, 0), onNode('a'));
    driver.move(at(2, 0));
    driver.move(at(22, 0));
    driver.move(at(42, 0));
    driver.up();
    expect(position('a')).toEqual(at(0, 0));
    expect(proposed.at(-1)).toMatchObject({ id: 'a', position: at(40, 0), dragging: false });
    expect(log.at(-1)).toBe('nodeDragStop');
  });

  it('that reports what the kernel finds wrong', () => {
    const { driver, events, state } = createDragFlow({ nodes: three() });
    const codes: string[] = [];
    events.on('flowError', ({ code }) => codes.push(code));
    // Nobody has measured it.
    state.addNodes(testNode('new', 0, 0));
    driver.drag(at(300, 300), at(320, 300), onNode('new'));
    expect(codes).toEqual(['015']);
  });
});

describe('in a large diagram', () => {
  it('a drag looks at the dragged nodes and what is above them, and at no other', () => {
    const looked = new Set<string>();
    const nodes = gridNodes(2000).map((node, i) => {
      const marked = i < 3 ? { ...node, ...selected } : node;
      return new Proxy(marked, {
        get: (target, field) => {
          looked.add(target.id);
          return Reflect.get(target, field) as unknown;
        },
      });
    });
    const { driver, committed, edges } = createDragFlow({ nodes, edges: chainEdges(gridNodes(4)) });
    expect(edges.ids()).toHaveLength(3);
    looked.clear();
    driver.down(at(0, 0), onNode('n1'));
    driver.move(at(2, 0));
    driver.move(at(22, 0));
    driver.move(at(42, 0));
    expect([...looked].sort()).toEqual(['n0', 'n1', 'n2']);
    // The commit goes through the ids once, for the inverse of the transaction.
    driver.up();
    expect(committed).toHaveLength(1);
  });

  it('options are read when a sample arrives', () => {
    const { driver, injector, position } = createDragFlow({ nodes: three() });
    const snapToGrid = signal(false);
    injector.get(FlowOptions).connect({ snapToGrid });
    driver.down(at(0, 0), onNode('a'));
    driver.move(at(2, 0));
    driver.move(at(24, 0));
    expect(position('a')).toEqual(at(22, 0));
    snapToGrid.set(true);
    driver.move(at(25, 0));
    expect(position('a')).toEqual(at(30, 0));
  });
});

describe('with onlyRenderVisibleElements', () => {
  /** `a` and `b` in view, `far` and `new` out of it; nobody has measured the handles of `new`. */
  function setup() {
    const unmeasured = testNode('new', 3000, 0, { selected: true });
    delete unmeasured.handles;
    const flow = createDragFlow({
      nodes: [
        testNode('a', 100, 100, { selected: true }),
        testNode('b', 300, 100, { selected: true }),
        testNode('far', 2000, 100, { selected: true }),
        unmeasured,
      ],
      options: { onlyRenderVisibleElements: true, autoPanOnNodeDrag: false },
    });
    const spatial = flow.injector.get(SpatialService);
    return { ...flow, visible: () => [...spatial.visibleNodeIds()], spatial };
  }

  it('only the node under the pointer has an element everywhere, the others while they are in view', () => {
    const { driver, visible, position, spatial } = setup();
    expect(visible()).toEqual(['a', 'b', 'new']);
    driver.down(at(110, 110), onNode('a'));
    driver.move(at(120, 110));
    expect(visible()).toEqual(['a', 'b', 'new']);
    driver.move(at(-1890, 110));
    expect(position('far')?.x).toBeLessThan(100);
    expect(visible()).toEqual(['a', 'far', 'new']);
    // Whoever asks about a place does not get the ones that are somewhere else.
    expect(spatial.nodesIn({ x: 0, y: 0, width: 800, height: 600 }, true)).toEqual(['a', 'far', 'new']);
    driver.up();
    expect(visible()).toEqual(['far', 'new']);
  });

  it('the box around the selection stays by itself, and a cancelled drag leaves nothing behind', () => {
    const { driver, visible, state } = setup();
    driver.down(at(110, 110), onBox);
    // As upstream the first move begins the drag and moves nothing.
    driver.move(at(120, 110));
    driver.move(at(-1890, 110));
    expect(visible()).toEqual(['far', 'new']);
    driver.cancel();
    expect(visible()).toEqual(['a', 'b', 'new']);
    expect(carriedNodes.has(state)).toBe(false);
  });
});
