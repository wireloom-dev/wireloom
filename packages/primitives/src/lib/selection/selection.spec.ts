// The selection without a browser: the sample driver, a clock moved by hand and the real states.
import { runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GridIndex } from '@wireloom/kernel';
import { ElementRegistry, FlowCommands, FlowEvents, FlowTransactions, InteractionState } from '../contracts';
import { provideWireloom, withGestures } from '../config';
import { at, finger, onBox, onNode } from '../drag/drag-harness.test-d';
import { chainEdges, gridNodes, paneTarget, targetOf, testNode } from '../testing-internal';
import { SPATIAL_INDEX_FACTORY } from '../tokens';
import { gesturePriorities, type FlowGesture, type FlowOptionValues, type GestureClaim } from '../types';
import { createSelectionFlow, onEdge, row } from './selection-harness.test-d';
import { injectOnSelectionChange } from './index';

const selected = { selected: true };
const none = [[], []];

describe('a click', () => {
  it('on a node or an edge selects it and nothing else', () => {
    const { driver, ids } = createSelectionFlow();
    const click = (target: ReturnType<typeof onEdge>) => {
      driver.down(at(5, 5), target);
      driver.up();
      return ids();
    };
    expect(click(onNode('a'))).toEqual([['a'], []]);
    expect(click(onEdge('ab'))).toEqual([[], ['ab']]);
    expect(click(onEdge('bc'))).toEqual([[], ['bc']]);
    expect(click(onNode('b'))).toEqual([['b'], []]);
    // A handle is a part of its node.
    expect(click(targetOf({ kind: 'handle', nodeId: 'c', handleId: null, type: 'source' }))).toEqual([['c'], []]);
  });

  it('on a part that stands for an edge selects the edge, by the same rules', () => {
    const { driver, ids, keys } = createSelectionFlow();
    const label = (id: string | undefined, selectsEdge?: boolean) =>
      targetOf({ kind: 'custom', name: 'label', id, selectsEdge });
    const click = (target: ReturnType<typeof onEdge>) => {
      driver.down(at(5, 5), target);
      driver.up();
      return ids();
    };
    click(onNode('a'));
    expect(click(label('ab'))).toEqual([['a'], []]);
    expect(click(label(undefined, true))).toEqual([['a'], []]);
    expect(click(label('ab', true))).toEqual([[], ['ab']]);
    keys.set(['multi-selection']);
    expect(click(label('bc', true))).toEqual([[], ['ab', 'bc']]);
    expect(click(label('ab', true))).toEqual([[], ['bc']]);
  });

  it('on a selected node keeps the others', () => {
    const { driver, ids } = createSelectionFlow({
      nodes: [testNode('a', 0, 0, selected), testNode('b', 200, 0, selected)],
      edges: [],
    });
    driver.down(at(5, 5), onNode('a'));
    driver.up();
    expect(ids()).toEqual([['a', 'b'], []]);
  });

  it('on the pane deselects everything, after (paneClick)', () => {
    const { driver, ids, events } = createSelectionFlow({ nodes: [testNode('a', 0, 0, selected)], edges: [] });
    const seen: unknown[] = [];
    events.on('paneClick', () => seen.push(ids()));
    driver.down(at(300, 300));
    driver.up();
    expect(seen).toHaveLength(1);
    expect(ids()).toEqual(none);
  });

  it('on the pane changes nothing with elementsSelectable off', () => {
    const { driver, ids, names } = createSelectionFlow({
      nodes: [testNode('a', 0, 0, selected)],
      options: { elementsSelectable: false },
    });
    driver.down(at(300, 300));
    driver.up();
    expect([ids(), names]).toEqual([[['a'], []], ['paneClick']]);
  });

  it('with the multi-selection key adds, and takes away only that element', () => {
    const { driver, ids, keys } = createSelectionFlow();
    keys.set(['multi-selection']);
    const steps = [onNode('a'), onEdge('bc'), onNode('b'), onNode('a'), onEdge('bc')].map((target) => {
      driver.down(at(5, 5), target);
      driver.up();
      return ids();
    });
    expect(steps).toEqual([
      [['a'], []],
      [['a'], ['bc']],
      [['a', 'b'], ['bc']],
      [['b'], ['bc']],
      [['b'], []],
    ]);
  });

  it('with the multi-selection key after a drag that moved nothing takes back what the drag did, as upstream', () => {
    const { driver, ids, keys, injector } = createSelectionFlow({ options: { snapToGrid: true, snapGrid: [40, 40] } });
    keys.set(['multi-selection']);
    const during: (string[] | undefined)[] = [];
    injector.get(FlowEvents).on('nodeDragStart', () => during.push(ids()[0]));
    driver.drag(at(5, 5), at(8, 8), onNode('a'));
    driver.drag(at(5, 5), at(8, 8), onNode('a'));
    expect([during, ids()]).toEqual([[['a'], ['a']], none]);
  });

  it.each([
    ['a click', onNode('a'), 0],
    ['a click', onEdge('ab'), 0],
    ['a drag', onNode('a'), 50],
  ] as const)('with the multi-selection key that deselects gives the focus back: %s', (_, target, by) => {
    const nodes = [testNode('a', 0, 0, selected), testNode('b', 200, 0, selected)];
    const edges = [{ id: 'ab', source: 'a', target: 'b', selected: true }];
    const { driver, keys, injector } = createSelectionFlow({ nodes, edges });
    const element = document.createElement('div');
    element.tabIndex = 0;
    document.body.append(element);
    const { part } = target;
    if (part.kind === 'node' || part.kind === 'edge') injector.get(ElementRegistry).register(element, part);
    element.focus();
    // It stays with an element that is still selected.
    driver.drag(at(5, 5), at(5 + by, 5), target);
    expect(document.activeElement).toBe(element);
    keys.set(['multi-selection']);
    driver.drag(at(5, 5), at(5 + by, 5), target);
    expect(document.activeElement).toBe(document.body);
    element.remove();
  });

  it.each([
    ['the flow', false, undefined, false],
    ['the element', true, false, false],
    ['the element against the flow', false, true, true],
  ])('selects only what can be selected: %s', (_, elementsSelectable, selectable, expected) => {
    const fields = selectable === undefined ? {} : { selectable };
    const { driver, ids } = createSelectionFlow({
      nodes: [testNode('a', 0, 0, fields), testNode('b', 200, 0)],
      edges: [{ id: 'ab', source: 'a', target: 'b', ...fields }],
      options: { elementsSelectable },
    });
    driver.down(at(5, 5), onNode('a'));
    driver.up();
    expect(ids()).toEqual(expected ? [['a'], []] : none);
    driver.down(at(5, 5), onEdge('ab'));
    driver.up();
    expect(ids()).toEqual(expected ? [[], ['ab']] : none);
  });

  it('without a drag threshold selects with the press, once', () => {
    const { driver, ids, keys, told } = createSelectionFlow({ options: { nodeDragThreshold: 0 } });
    keys.set(['multi-selection']);
    driver.down(at(5, 5), onNode('a'));
    driver.up();
    TestBed.tick();
    // Twice would have taken it away again.
    expect([ids(), told()]).toEqual([[['a'], []], [[['a'], []]]]);
  });

  it('with selectNodesOnDrag off still selects, and a drag of another node deselects everything', () => {
    const { driver, ids } = createSelectionFlow({ options: { selectNodesOnDrag: false, nodeDragThreshold: 0 } });
    driver.down(at(5, 5), onNode('a'));
    driver.up();
    expect(ids()).toEqual([['a'], []]);
    driver.drag(at(205, 5), at(260, 60), onNode('b'));
    expect(ids()).toEqual(none);
  });

  it('is one transaction by the user', () => {
    const { driver, committed } = createSelectionFlow({
      nodes: [testNode('a', 0, 0, selected), testNode('b', 200, 0)],
      edges: [{ id: 'ab', source: 'a', target: 'b', selected: true }],
    });
    driver.down(at(5, 5), onNode('b'));
    driver.up();
    expect(committed.map(({ meta, nodeChanges, edgeChanges }) => [meta.origin, nodeChanges, edgeChanges])).toEqual([
      [
        'user',
        [
          { id: 'a', type: 'select', selected: false },
          { id: 'b', type: 'select', selected: true },
        ],
        [{ id: 'ab', type: 'select', selected: false }],
      ],
    ]);
  });
});

describe('the marquee', () => {
  it('selects while it is drawn, and keeps the selection', () => {
    const { draw, driver, ids, selection, names, committed, injector } = createSelectionFlow({
      nodes: row().nodes.map((node) => (node.id === 'c' ? { ...node, selected: true } : node)),
    });
    draw([-10, -10], [50, 60]);
    // The first movement begins it and takes the old selection away.
    expect(ids()).toEqual(none);
    expect(selection.rect()).toEqual({ startX: -10, startY: -10, x: -10, y: -10, width: 60, height: 70 });
    driver.move(at(110, 60));
    // With its edge, as upstream.
    expect(ids()).toEqual([['a'], ['ab']]);
    driver.move(at(310, 60));
    expect(ids()).toEqual([
      ['a', 'b'],
      ['ab', 'bc'],
    ]);
    driver.move(at(110, 60));
    expect(ids()).toEqual([['a'], ['ab']]);
    expect(committed).toEqual([]);
    driver.up();
    expect([ids(), selection.rect(), names]).toEqual([[['a'], ['ab']], null, ['selectionStart', 'selectionEnd']]);
    expect(committed).toHaveLength(1);
    expect(committed[0]?.meta).toMatchObject({ origin: 'user', gesture: 'marquee' });
    // One undo has the selection from before the marquee.
    injector.get(FlowTransactions).commit(committed[0]?.inverse ?? {});
    expect(ids()).toEqual([['c'], []]);
  });

  it('takes nodes that overlap it with selectionMode partial', () => {
    const { draw, ids } = createSelectionFlow({
      options: { selectionMode: 'partial' },
    });
    draw([-10, -10], [50, 20]);
    expect(ids()[0]).toEqual(['a']);
  });

  it('leaves out what is hidden or cannot be selected', () => {
    const { draw, ids } = createSelectionFlow({
      nodes: [
        testNode('a', 0, 0, { hidden: true }),
        testNode('b', 200, 0, { selectable: false }),
        testNode('c', 400, 0),
      ],
      edges: [
        { id: 'ac', source: 'a', target: 'c', selectable: false },
        { id: 'bc', source: 'b', target: 'c' },
      ],
    });
    draw([-10, -10], [600, 100]);
    expect(ids()).toEqual([['c'], ['bc']]);
  });

  it('starts over a node with the key, and neither drags it nor pans', () => {
    const { driver, keys, ids, position, viewport, log } = createSelectionFlow();
    keys.set(['selection']);
    driver.down(at(150, 20), onNode('b'));
    driver.move(at(310, 60));
    driver.move(at(320, 90));
    driver.up();
    expect([position('b'), viewport.viewport(), log]).toEqual([at(200, 0), { x: 0, y: 0, zoom: 1 }, []]);
    expect(ids()).toEqual(none);
  });

  it.each([
    ['elementsSelectable is off', { elementsSelectable: false }, paneTarget],
    ['it starts behind the boundary nokey', {}, targetOf({ kind: 'pane' }, { boundaries: ['nokey'] })],
  ])('does not start when %s', (_, options, target) => {
    const { driver, keys, names, injector } = createSelectionFlow({ options });
    keys.set(['selection']);
    driver.down(at(-10, -10), target);
    driver.move(at(300, 100));
    expect(injector.get(InteractionState).selecting()).toBe(false);
    driver.up();
    expect(names.includes('selectionStart')).toBe(false);
  });

  describe('with selectionOnDrag', () => {
    const options = {
      selectionOnDrag: true,
      panOnDrag: [1, 2],
      paneDragThreshold: 5,
    } satisfies Partial<FlowOptionValues>;

    it('starts on the pane behind the threshold, and does not pan', () => {
      const { driver, ids, names, viewport } = createSelectionFlow({ options });
      driver.down(at(-10, -10));
      driver.move(at(-5, -10));
      expect(names).toEqual([]);
      driver.move(at(110, 60));
      driver.up();
      expect(names).toEqual(['selectionStart', 'selectionEnd']);
      expect([ids()[0], viewport.viewport().x]).toEqual([['a'], 0]);
      // A press that ends before the threshold is a click.
      driver.down(at(300, 300));
      driver.move(at(303, 300));
      driver.up();
      expect(names.slice(2)).toEqual(['paneClick']);
      expect(ids()).toEqual(none);
    });

    it('pans when the primary button pans', () => {
      const { driver, names, viewport } = createSelectionFlow({ options: { ...options, panOnDrag: true } });
      driver.drag(at(300, 300), at(350, 300));
      expect([names, viewport.viewport().x]).toEqual([[], 50]);
    });

    it('draws nothing from a node or an edge', () => {
      const { driver, names } = createSelectionFlow({ options });
      driver.drag(at(10, 10), at(300, 300), onNode('a'));
      driver.drag(at(150, 20), at(300, 300), onEdge('ab'));
      expect(names).toEqual([]);
    });

    it.each([
      ['pans with a finger', options, [], 'pan'],
      ['draws with a finger and the key', options, ['selection'], 'marquee'],
      ['draws with a finger when nothing pans', { ...options, panOnDrag: false }, [], 'marquee'],
    ] as const)('%s', (_, values, held, expected) => {
      const { driver, keys, viewport, names } = createSelectionFlow({ options: values });
      keys.set([...held]);
      driver.down(at(300, 300), paneTarget, finger(0));
      for (const x of [320, 340, 360]) driver.move(at(x, 300), paneTarget, finger(0));
      driver.up(paneTarget, finger(0));
      expect([names, viewport.viewport().x !== 0]).toEqual(
        expected === 'pan' ? [[], true] : [['selectionStart', 'selectionEnd'], false],
      );
    });
  });

  it('is the only gesture that runs, and as upstream the wheel moves nothing meanwhile', () => {
    const { draw, driver, injector, position, viewport } = createSelectionFlow();
    draw([-10, -10], [110, 60]);
    const { active, selecting } = injector.get(InteractionState);
    driver.down(at(210, 10), onNode('b'), { ...finger(1), pointerType: 'pen' });
    driver.move(at(260, 60), onNode('b'), { ...finger(1), pointerType: 'pen' });
    driver.wheel({ x: 0, y: -100 });
    expect([active(), selecting(), position('b')]).toEqual([['marquee'], true, at(200, 0)]);
    expect(viewport.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('puts everything back when it is cancelled, the box too', () => {
    const flow = createSelectionFlow({
      nodes: row().nodes.map((node) => (node.id === 'c' ? { ...node, selected: true } : node)),
    });
    const { draw, driver, ids, selection, names, committed } = flow;
    selection.setBoxActive(true);
    draw([-10, -10], [110, 60]);
    expect([ids(), selection.boxActive()]).toEqual([[['a'], ['ab']], false]);
    driver.cancel();
    expect([ids(), selection.rect(), selection.boxActive()]).toEqual([[['c'], []], null, true]);
    expect([names, committed]).toEqual([['selectionStart', 'selectionEnd'], []]);
  });

  it('survives a handler that ends it', () => {
    const { draw, driver, events, ids, selection, names } = createSelectionFlow();
    events.on('selectionStart', () => {
      driver.cancel();
    });
    draw([-10, -10], [110, 60], [310, 60]);
    driver.up();
    expect([ids(), selection.rect(), names]).toEqual([none, null, ['selectionStart', 'selectionEnd']]);
  });

  it('proposes the right changes to a controlled flow that has not answered yet', () => {
    const { draw, driver, events, written, ids } = createSelectionFlow({ options: { controlled: true } });
    const offered: unknown[] = [];
    events.on('nodeChanges', (changes) => {
      offered.push(changes.toArray().map((change) => 'selected' in change && [change.id, change.selected]));
    });
    draw([190, -10], [310, 60], [100, 60], [-10, 60]);
    driver.move(at(100, 60));
    driver.up();
    expect(offered).toEqual([[['b', true]], [['b', false]], [['a', true]], [['a', false]]]);
    expect([ids(), written]).toEqual([none, []]);
  });

  it('can be taken out, and everything else about the selection still works', () => {
    TestBed.configureTestingModule({ providers: [provideWireloom(withGestures({ remove: 'marquee' }))] });
    const { draw, driver, ids, names, told, selection } = createSelectionFlow();
    draw([-10, -10], [110, 60]);
    driver.up();
    expect([names, ids()]).toEqual([['paneClick'], none]);
    driver.down(at(5, 5), onNode('a'));
    driver.up();
    TestBed.tick();
    expect(told()).toEqual([[['a'], []]]);
    selection.selectAll();
    expect(ids()[0]).toEqual(['a', 'b', 'c']);
  });

  it('leaves the pointer to a gesture of somebody else', () => {
    const drawn: string[] = [];
    class Lasso implements FlowGesture {
      readonly name = 'lasso';
      readonly priority = gesturePriorities.marquee + 5;
      recognize(): GestureClaim {
        const session = { move: () => drawn.push('move'), end: () => drawn.push('end'), cancel: () => undefined };
        return { threshold: { distance: 1 }, start: () => session };
      }
    }
    TestBed.configureTestingModule({ providers: [provideWireloom(withGestures({ remove: 'marquee' }, Lasso))] });
    const { draw, driver, names } = createSelectionFlow();
    draw([-10, -10], [110, 60]);
    driver.up();
    expect([drawn, names]).toEqual([['move', 'end'], []]);
  });
});

describe('the marquee and the viewport', () => {
  it('pans at the edge, keeps its corner in the flow and selects what comes', () => {
    const { draw, frame, viewport, selection, ids, driver, clock } = createSelectionFlow({
      nodes: [testNode('far', 850, 100)],
      edges: [],
    });
    draw([700, 50], [790, 300]);
    expect(viewport.viewport().x).toBe(0);
    const speeds = [1, 2, 3].map(() => {
      const { x } = viewport.viewport();
      frame();
      return x - viewport.viewport().x;
    });
    expect(new Set(speeds).size).toBe(1);
    expect(speeds[0]).toBeGreaterThan(0);
    const { x } = viewport.viewport();
    expect(selection.rect()).toMatchObject({ startX: 700, x: 700 + x, width: 90 - x });
    expect(ids()[0]).toEqual([]);
    for (let i = 0; i < 40; i++) frame();
    expect(ids()[0]).toEqual(['far']);
    // Frames that nobody has painted yet are made up for before the release.
    const before = viewport.viewport().x;
    clock.tick();
    driver.up();
    expect(before - viewport.viewport().x).toBe(speeds[0]);
    const { x: end } = viewport.viewport();
    frame();
    frame();
    expect(viewport.viewport().x).toBe(end);
  });

  it('stops when the pointer comes back, when it is cancelled, and does not start with autoPanOnSelection off', () => {
    const stands = ({ frame, viewport }: ReturnType<typeof createSelectionFlow>): boolean => {
      const before = viewport.viewport();
      frame();
      frame();
      return viewport.viewport() === before;
    };
    const flow = createSelectionFlow();
    flow.draw([300, 300], [790, 300]);
    expect(stands(flow)).toBe(false);
    flow.driver.move(at(400, 300));
    expect(stands(flow)).toBe(true);
    flow.driver.move(at(790, 300));
    expect(stands(flow)).toBe(false);
    flow.driver.cancel();
    expect(stands(flow)).toBe(true);
    const off = createSelectionFlow({ options: { autoPanOnSelection: false } });
    off.draw([300, 300], [790, 300]);
    expect(stands(off)).toBe(true);
  });

  it('follows whatever else moves the viewport', () => {
    const { draw, viewport, selection, ids } = createSelectionFlow();
    draw([-10, -10], [110, 60]);
    expect(ids()[0]).toEqual(['a']);
    void viewport.setViewport({ x: -200, y: 0, zoom: 1 });
    TestBed.tick();
    expect(selection.rect()).toMatchObject({ x: -210, width: 320 });
    expect(ids()[0]).toEqual(['a', 'b']);
  });
});

describe('the box around the selected nodes', () => {
  it('comes after a marquee with a node in it, and goes with the next one', () => {
    const { draw, driver, selection } = createSelectionFlow();
    draw([-10, -10], [110, 60]);
    expect(selection.boxActive()).toBe(false);
    driver.up();
    expect(selection.boxActive()).toBe(true);
    draw([300, 300], [310, 310]);
    expect(selection.boxActive()).toBe(false);
    driver.up();
    expect(selection.boxActive()).toBe(false);
  });

  it('goes with a click on a node, an edge or the pane, and does not come with clicks', () => {
    const { draw, driver, selection, keys } = createSelectionFlow();
    for (const target of [onNode('a'), onNode('c'), onEdge('ab'), paneTarget]) {
      draw([-10, -10], [110, 60]);
      driver.up();
      keys.set([]);
      expect(selection.boxActive()).toBe(true);
      driver.down(at(5, 5), target);
      driver.up();
      expect(selection.boxActive()).toBe(false);
    }
    keys.set(['multi-selection']);
    for (const id of ['a', 'b']) {
      driver.down(at(5, 5), onNode(id));
      driver.up();
    }
    expect([selection.nodeIds(), selection.boxActive()]).toEqual([['a', 'b'], false]);
  });

  it('goes for good with its last node', () => {
    const { draw, driver, selection } = createSelectionFlow();
    draw([-10, -10], [110, 60]);
    driver.up();
    TestBed.tick();
    selection.clear();
    expect(selection.boxActive()).toBe(false);
    TestBed.tick();
    selection.select({ nodes: ['b'] });
    expect(selection.boxActive()).toBe(false);
  });

  it('drags the nodes, and tells of clicks and menus with them', () => {
    const { draw, driver, keys, events, names, position, ids } = createSelectionFlow();
    const seen: string[][] = [];
    for (const name of ['selectionClick', 'selectionContextMenu'] as const)
      events.on(name, ({ nodes }) => seen.push(nodes.map(({ id }) => id)));
    draw([-10, -10], [310, 60]);
    driver.up();
    keys.set([]);
    names.length = 0;
    driver.down(at(5, 5), onBox);
    driver.up();
    driver.down(at(5, 5), onBox, { button: 2 });
    driver.up();
    expect(names).toEqual(['selectionClick', 'selectionContextMenu']);
    expect(seen).toEqual([
      ['a', 'b'],
      ['a', 'b'],
    ]);
    driver.drag(at(5, 5), at(45, 5), onBox, 2);
    expect([position('a'), position('b'), ids()[0]]).toEqual([at(20, 0), at(220, 0), ['a', 'b']]);
  });
});

describe('(selectionChange)', () => {
  it('comes once for each change, whatever caused it, and never twice with the same sets', () => {
    const { driver, told, selection, array, draw } = createSelectionFlow();
    const after = (action: () => void) => {
      action();
      TestBed.tick();
      return told();
    };
    expect(told()).toEqual([]);
    const click = (target: ReturnType<typeof onEdge>) => (): void => {
      driver.down(at(5, 5), target);
      driver.up();
    };
    expect(after(click(onNode('a')))).toEqual([[['a'], []]]);
    expect(after(click(onNode('a')))).toEqual([]);
    // Two lists change, and it is one change.
    expect(after(click(onEdge('ab')))).toEqual([[[], ['ab']]]);
    expect(
      after(() => {
        selection.replace({ nodes: ['b'], edges: ['ab'] });
      }),
    ).toEqual([[['b'], ['ab']]]);
    expect(
      after(() => {
        selection.clear();
        selection.replace({ nodes: ['b'], edges: ['ab'] });
      }),
    ).toEqual([]);
    // The application writes its array.
    expect(
      after(() => {
        array.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id !== 'b' })));
      }),
    ).toEqual([[['a', 'c'], ['ab']]]);
    expect(
      after(() => {
        array.update((nodes) => [...nodes].reverse());
      }),
    ).toEqual([]);
    expect(
      after(() => {
        draw([-10, -10], [110, 60]);
      }),
    ).toEqual([[['a'], ['ab']]]);
    expect(
      after(() => {
        driver.move(at(120, 70));
      }),
    ).toEqual([]);
    expect(
      after(() => {
        driver.up();
      }),
    ).toEqual([]);
    expect(after(click(paneTarget))).toEqual([none]);
    expect(after(click(paneTarget))).toEqual([]);
  });

  it('tells of the elements in the order of the arrays, not in the one they were selected in', () => {
    const { selection, events, driver, told } = createSelectionFlow();
    for (const [node, edge] of [
      ['c', 'bc'],
      ['a', 'ab'],
    ] as const) {
      selection.select({ nodes: [node], edges: [edge] });
      TestBed.tick();
    }
    expect(told().at(-1)).toEqual([
      ['a', 'c'],
      ['ab', 'bc'],
    ]);
    const clicked: string[][] = [];
    events.on('selectionClick', ({ nodes }) => clicked.push(nodes.map(({ id }) => id)));
    driver.down(at(5, 5), onBox);
    driver.up();
    expect(clicked).toEqual([['a', 'c']]);
  });

  it('comes when only edges change', () => {
    const { driver, told } = createSelectionFlow();
    for (const target of [onEdge('ab'), onEdge('bc'), paneTarget]) {
      driver.down(at(5, 5), target);
      driver.up();
      TestBed.tick();
    }
    expect(told()).toEqual([[[], ['ab']], [[], ['bc']], none]);
  });

  it('tells of nodes that are selected from the start', () => {
    const { ids, told } = createSelectionFlow({ nodes: [testNode('a', 0, 0, selected)], edges: [] });
    expect(ids()).toEqual([['a'], []]);
    expect(told()).toEqual([[['a'], []]]);
  });

  it('is heard by injectOnSelectionChange', () => {
    const { injector, selection } = createSelectionFlow();
    const heard: string[][] = [];
    runInInjectionContext(injector, () => {
      injectOnSelectionChange(({ nodes }) => heard.push(nodes.map(({ id }) => id)));
    });
    selection.select({ nodes: ['a'] });
    TestBed.tick();
    expect(heard).toEqual([['a']]);
  });
});

describe('the state of the selection', () => {
  it('selects, deselects, replaces and clears, each as one transaction', () => {
    const { selection, ids, committed } = createSelectionFlow({
      nodes: [testNode('a', 0, 0), testNode('b', 200, 0), testNode('fixed', 400, 0, { selectable: false })],
    });
    selection.select({ nodes: ['a', 'a', 'fixed', 'nobody'], edges: ['ab'] });
    expect(ids()).toEqual([['a'], ['ab']]);
    selection.select({ nodes: ['b'] });
    selection.deselect({ nodes: ['a', 'nobody'] });
    expect(ids()).toEqual([['b'], ['ab']]);
    selection.deselect({ edges: ['ab'] });
    selection.replace({ nodes: ['a'], edges: ['bc'] });
    expect(ids()).toEqual([['a'], ['bc']]);
    selection.clear();
    selection.clear();
    expect(ids()).toEqual(none);
    expect(committed.map(({ meta }) => meta.origin)).toEqual(Array(6).fill('api'));
  });

  it('is asked through the interceptors, and never disagrees with the nodes', () => {
    const { selection, injector, state, driver } = createSelectionFlow();
    injector.get(FlowTransactions).intercept((changes, next) => {
      next({ ...changes, nodeChanges: changes.nodeChanges.filter((change) => !('id' in change) || change.id !== 'a') });
    });
    selection.selectAll();
    driver.down(at(5, 5), onNode('a'));
    driver.up();
    expect(selection.nodeIds()).toEqual(state.list().flatMap(({ id, selected: is }) => (is ? [id] : [])));
    expect(state.node('a')?.selected).toBeFalsy();
  });

  it('has commands', () => {
    const { injector, ids } = createSelectionFlow();
    const commands = injector.get(FlowCommands);
    const canClear = commands.canExecute('selection.clear');
    expect(canClear()).toBe(false);
    void commands.execute('selection.selectAll');
    expect(ids()).toEqual([
      ['a', 'b', 'c'],
      ['ab', 'bc'],
    ]);
    expect(canClear()).toBe(true);
    void commands.execute('selection.clear');
    expect([ids(), canClear()]).toEqual([none, false]);
  });
});

describe('a marquee over ten thousand nodes', () => {
  /** The index of the library, which notes what the marquee has got from it. */
  class Watched<T> extends GridIndex<T> {
    static asked: string[][] = [];
    override search(...query: Parameters<GridIndex<T>['search']>) {
      const found = super.search(...query);
      Watched.asked.push(found.map(({ id }) => id));
      return found;
    }
  }

  it('writes nothing in a frame that finds the same, and gets no node outside from the index', () => {
    const nodes = gridNodes(10_000);
    const providers = [{ provide: SPATIAL_INDEX_FACTORY, useValue: () => new Watched() }];
    const { draw, driver, events, ids, selection, state } = createSelectionFlow({
      nodes,
      edges: chainEdges(nodes),
      providers,
    });
    let frames = 0;
    let changesets = 0;
    events.on('transactionFrame', () => frames++);
    events.on('nodeChanges', () => changesets++);
    events.on('edgeChanges', () => changesets++);
    Watched.asked = [];
    draw([-20, -20], [270, 160]);
    expect(ids()[0]).toEqual(['n0', 'n1', 'n10', 'n11']);
    expect([frames, changesets]).toEqual([1, 2]);
    const before = [state.selectedIds(), selection.edgeIds()];
    driver.move(at(271, 161));
    driver.move(at(272, 160));
    expect(state.selectedIds()).toBe(before[0]);
    expect(selection.edgeIds()).toBe(before[1]);
    expect([frames, changesets]).toEqual([1, 2]);
    // One question for each frame.
    expect(Watched.asked.map((found) => [...found].sort())).toEqual(Array(3).fill(['n0', 'n1', 'n10', 'n11']));
    driver.up();
  });
});
