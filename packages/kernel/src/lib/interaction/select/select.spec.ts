import { describe, expect, it } from 'vitest';

import {
  SelectionMode,
  type Edge,
  type InternalNode,
  type Node,
  type PointerSample,
  type SelectionChange,
  type XYPosition,
} from '../../model/index.js';
import { getNodeEntry, GridIndex, LinearIndex, type SpatialEntry, type SpatialIndex } from '../../spatial/index.js';
import type { SessionContext } from '../session/index.js';
import {
  clearSelection,
  getSelectionBounds,
  isSelectable,
  replaceSelection,
  selectAll,
  selectOnClick,
  selectOnDragStart,
  selectSession,
  type ClickSelectionOptions,
  type ClickTarget,
  type SelectedIds,
  type SelectEffect,
  type SelectGeometry,
  type SelectionChanges,
  type SelectOptions,
  type SelectState,
} from './index.js';

const none: SelectedIds = { nodeIds: [], edgeIds: [] };
const nothing: SelectionChanges = { nodeChanges: [], edgeChanges: [] };
const on = (...ids: string[]): SelectionChange[] => ids.map((id) => ({ id, type: 'select', selected: true }));
const off = (...ids: string[]): SelectionChange[] => ids.map((id) => ({ id, type: 'select', selected: false }));

describe('selectOnClick', () => {
  const options: ClickSelectionOptions = {
    elementsSelectable: true,
    nodesDraggable: true,
    multiSelectionActive: false,
    selectNodesOnDrag: true,
    nodeDragThreshold: 1,
  };
  const multi = { multiSelectionActive: true };
  const selected: SelectedIds = { nodeIds: ['a', 'b'], edgeIds: ['e'] };
  const node = (id: string, more: Partial<Node> = {}): ClickTarget => ({ kind: 'node', node: { id, ...more } });
  const edge = (id: string, more: Partial<Edge> = {}): ClickTarget => ({ kind: 'edge', edge: { id, ...more } });
  const pane: ClickTarget = { kind: 'pane' };

  it.each<[string, ClickTarget, Partial<ClickSelectionOptions>, SelectionChanges]>([
    [
      'an unselected node replaces the selection',
      node('c'),
      {},
      { nodeChanges: [...off('a', 'b'), ...on('c')], edgeChanges: off('e') },
    ],
    ['a selected node keeps the selection', node('a'), {}, nothing],
    ['an unselected node is added with the key', node('c'), multi, { nodeChanges: on('c'), edgeChanges: [] }],
    ['a selected node is taken away with the key', node('a'), multi, { nodeChanges: off('a'), edgeChanges: [] }],
    [
      'an unselected edge replaces the selection',
      edge('f'),
      {},
      { nodeChanges: off('a', 'b'), edgeChanges: [...off('e'), ...on('f')] },
    ],
    ['a selected edge replaces the selection as well', edge('e'), {}, { nodeChanges: off('a', 'b'), edgeChanges: [] }],
    ['an unselected edge is added with the key', edge('f'), multi, { nodeChanges: [], edgeChanges: on('f') }],
    ['a selected edge is taken away with the key', edge('e'), multi, { nodeChanges: [], edgeChanges: off('e') }],
    ['the pane clears the selection', pane, {}, { nodeChanges: off('a', 'b'), edgeChanges: off('e') }],
    [
      'the pane clears the selection with the key too',
      pane,
      multi,
      { nodeChanges: off('a', 'b'), edgeChanges: off('e') },
    ],
    ['the pane keeps it while selecting is off', pane, { elementsSelectable: false }, nothing],
    ['a node that is not selectable changes nothing', node('c', { selectable: false }), {}, nothing],
    ['an edge that is not selectable changes nothing', edge('f', { selectable: false }), multi, nothing],
    ['nothing is selected while selecting is off', node('c'), { elementsSelectable: false }, nothing],
    [
      'the field of the element wins over the option',
      node('c', { selectable: true }),
      { elementsSelectable: false, ...multi },
      { nodeChanges: on('c'), edgeChanges: [] },
    ],
    ['a node its press has selected is not toggled again', node('a'), { nodeDragThreshold: 0, ...multi }, nothing],
    [
      'the press selects nothing without selectNodesOnDrag',
      node('a'),
      { nodeDragThreshold: 0, selectNodesOnDrag: false, ...multi },
      { nodeChanges: off('a'), edgeChanges: [] },
    ],
    [
      'the press selects nothing on a node that stays',
      node('a', { draggable: false }),
      { nodeDragThreshold: 0, ...multi },
      { nodeChanges: off('a'), edgeChanges: [] },
    ],
  ])('%s', (_, target, more, changes) => {
    expect(selectOnClick(selected, target, { ...options, ...more })).toEqual(changes);
  });
});

describe('selectOnDragStart', () => {
  const options = { elementsSelectable: true, multiSelectionActive: false, selectNodesOnDrag: true };
  const selected: SelectedIds = { nodeIds: ['a', 'b'], edgeIds: ['e'] };
  const cleared: SelectionChanges = { nodeChanges: off('a', 'b'), edgeChanges: off('e') };

  it('keeps the selection when a selected node is pressed for a drag', () => {
    expect(selectOnDragStart(selected, { id: 'a' }, options)).toEqual(nothing);
    expect(selectOnDragStart(selected, { id: 'a' }, { ...options, selectNodesOnDrag: false })).toEqual(nothing);
  });

  it('selects an unselected node, in place of the selection or in addition to it', () => {
    expect(selectOnDragStart(selected, { id: 'c' }, options)).toEqual({
      nodeChanges: [...off('a', 'b'), ...on('c')],
      edgeChanges: off('e'),
    });
    expect(selectOnDragStart(selected, { id: 'c' }, { ...options, multiSelectionActive: true })).toEqual({
      nodeChanges: on('c'),
      edgeChanges: [],
    });
  });

  it('clears the selection and does not select the node when selectNodesOnDrag is off', () => {
    const withoutSelecting = { ...options, selectNodesOnDrag: false };
    expect(selectOnDragStart(selected, { id: 'c' }, withoutSelecting)).toEqual(cleared);
    expect(selectOnDragStart(selected, { id: 'c' }, { ...withoutSelecting, multiSelectionActive: true })).toEqual(
      nothing,
    );
  });

  it('does the same for a node that is not selectable', () => {
    expect(selectOnDragStart(selected, { id: 'c', selectable: false }, options)).toEqual(cleared);
  });
});

describe('select all, clear and replace', () => {
  const nodes = [
    { id: 'a', selected: true },
    { id: 'b' },
    { id: 'c', selectable: false },
    { id: 'd', selectable: true },
  ];
  const edges = [{ id: 'e' }, { id: 'f', selectable: false }, { id: 'g', selected: true, selectable: false }];

  it('selects everything that can be selected and is not', () => {
    expect(selectAll(nodes, edges, true)).toEqual({ nodeChanges: on('b', 'd'), edgeChanges: on('e') });
  });

  it('leaves out what is hidden', () => {
    const hidden = { hidden: true, selectable: true };
    expect(selectAll([{ id: 'a', ...hidden }, { id: 'b' }], [{ id: 'e', ...hidden }], true)).toEqual({
      nodeChanges: on('b'),
      edgeChanges: [],
    });
  });

  it('lets the field of an element win over the option of the flow', () => {
    expect(selectAll(nodes, edges, false)).toEqual({ nodeChanges: on('d'), edgeChanges: [] });
    expect(isSelectable({ selectable: true }, false)).toBe(true);
    expect(isSelectable({ selectable: false }, true)).toBe(false);
    expect(isSelectable({}, false)).toBe(false);
  });

  it('clears everything that is selected', () => {
    expect(clearSelection({ nodeIds: ['a', 'c'], edgeIds: ['g'] })).toEqual({
      nodeChanges: off('a', 'c'),
      edgeChanges: off('g'),
    });
  });

  it('is empty when nothing would change', () => {
    expect(selectAll([{ id: 'a', selected: true }], [{ id: 'f', selectable: false }], true)).toEqual(nothing);
    expect(clearSelection(none)).toEqual(nothing);
    expect(replaceSelection({ nodeIds: ['a', 'b'], edgeIds: ['e'] }, { nodeIds: ['b', 'a'], edgeIds: ['e'] })).toEqual(
      nothing,
    );
  });

  it('replaces a selection by naming only what flips', () => {
    expect(replaceSelection({ nodeIds: ['a', 'b'], edgeIds: [] }, { nodeIds: ['b', 'c'], edgeIds: ['e'] })).toEqual({
      nodeChanges: [...off('a'), ...on('c')],
      edgeChanges: on('e'),
    });
  });
});

/** A node of 100 by 50. */
function nodeAt(id: string, x: number, y: number, more: Partial<Node> = {}): InternalNode {
  const node = { id, position: { x, y }, data: {}, ...more };
  return {
    ...node,
    measured: { width: 100, height: 50 },
    internals: {
      positionAbsolute: { x, y },
      z: 0,
      userNode: node,
      isParent: false,
      handleBounds: { source: [], target: [] },
    },
  };
}

describe('getSelectionBounds', () => {
  it('is the rectangle around the selected nodes, in flow coordinates', () => {
    const nodes = [
      nodeAt('a', -50, 10, { selected: true }),
      nodeAt('b', 200, 100, { selected: true }),
      nodeAt('c', 900, 900),
    ];
    expect(getSelectionBounds(nodes)).toEqual({ x: -50, y: 10, width: 350, height: 140 });
  });

  it('is a zero rectangle without a selected node', () => {
    expect(getSelectionBounds([nodeAt('c', 900, 900)])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
});

const at = (x: number, y: number, more: Partial<PointerSample> = {}): PointerSample => ({
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  buttons: 1,
  // The pane is not at the corner of the browser viewport.
  client: { x: x + 7, y: y + 9 },
  container: { x, y },
  flow: { x, y },
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
  target: {},
  ...more,
});

// a and b are next to each other, c is far to the right. The pane shows 500 by 400.
const threeNodes = [nodeAt('a', 100, 100), nodeAt('b', 250, 100), nodeAt('c', 700, 100)];
const threeEdges: Edge[] = [
  { id: 'ab', source: 'a', target: 'b' },
  { id: 'bc', source: 'b', target: 'c' },
  { id: 'locked', source: 'a', target: 'b', selectable: false },
];

type Setup = {
  nodes?: readonly InternalNode[];
  index?: SpatialIndex<InternalNode>;
  edges?: readonly Edge[];
  options?: Partial<SelectOptions>;
  selected?: SelectedIds;
};

/** A flow that applies what a session asks for, as the runtime does. */
class Flow {
  state: SelectState | undefined;
  viewport = { x: 0, y: 0, zoom: 1 };
  options: SelectOptions;
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  readonly index: SpatialIndex<InternalNode>;
  readonly edges: readonly Edge[];

  constructor({
    nodes = threeNodes,
    index = new GridIndex(),
    edges = threeEdges,
    options,
    selected = none,
  }: Setup = {}) {
    index.load(nodes.map(getNodeEntry));
    this.index = index;
    this.edges = edges;
    this.nodeIds = new Set(selected.nodeIds);
    this.edgeIds = new Set(selected.edgeIds);
    this.options = {
      elementsSelectable: true,
      selectionMode: SelectionMode.Full,
      paneDragThreshold: 1,
      selectionKeyPressed: false,
      autoPanOnSelection: false,
      autoPanSpeed: 15,
      ...options,
    };
  }

  get context(): SessionContext<SelectGeometry, SelectOptions> {
    const geometry: SelectGeometry = {
      nodes: this.index,
      connections: (nodeId) =>
        this.edges
          .filter(({ source, target }) => source === nodeId || target === nodeId)
          .map(({ id }) => ({ edgeId: id })),
      edge: (edgeId) => this.edges.find(({ id }) => id === edgeId),
      selected: this.selected,
      size: { width: 500, height: 400 },
    };
    return { geometry, options: this.options, viewport: this.viewport };
  }

  get selected(): SelectedIds {
    return { nodeIds: [...this.nodeIds], edgeIds: [...this.edgeIds] };
  }

  press(x: number, y: number): this {
    const step = selectSession.start({ sample: at(x, y) }, this.context);
    if (!step) throw new Error('declined');
    this.#take(step.state, step.effects);
    return this;
  }

  move(x: number, y: number, more: Partial<PointerSample> = {}): readonly SelectEffect[] {
    const { state, effects } = selectSession.move(this.running, at(x, y, more), this.context);
    return this.#take(state, effects);
  }

  /** Moves the viewport and tells the session. */
  pan(delta: XYPosition, zoom = this.viewport.zoom): readonly SelectEffect[] {
    this.viewport = { x: this.viewport.x + delta.x, y: this.viewport.y + delta.y, zoom };
    const { state, effects } = selectSession.tick(this.running, { time: 0, viewportDelta: delta }, this.context);
    return this.#take(state, effects);
  }

  end(x: number, y: number, more: Partial<PointerSample> = {}): readonly SelectEffect[] {
    const { state, effects } = selectSession.end(this.running, at(x, y, more), this.context);
    return this.#take(state, effects);
  }

  cancel(): readonly SelectEffect[] {
    const { state, effects } = selectSession.cancel(this.running, this.context);
    return this.#take(state, effects);
  }

  get running(): SelectState {
    if (!this.state) throw new Error('not started');
    return this.state;
  }

  #take(state: SelectState, effects: readonly SelectEffect[]): readonly SelectEffect[] {
    this.state = state;
    for (const effect of effects) {
      if (effect.type !== 'changes') continue;
      for (const [ids, changes] of [
        [this.nodeIds, effect.nodeChanges],
        [this.edgeIds, effect.edgeChanges],
      ] as const) {
        for (const change of changes) {
          if (change.type !== 'select') throw new Error('not a selection change');
          if (change.selected) ids.add(change.id);
          else ids.delete(change.id);
        }
      }
    }
    return effects;
  }
}

const live = (nodeChanges: SelectionChange[], edgeChanges: SelectionChange[] = []): SelectEffect => ({
  type: 'changes',
  nodeChanges,
  edgeChanges,
  live: true,
});

describe('starting a marquee', () => {
  const declines = (sample: PointerSample, options: Partial<SelectOptions> = {}): boolean =>
    selectSession.start({ sample }, new Flow({ options }).context) === null;

  it('declines another button, a no-key boundary, and every press while selecting is off', () => {
    expect(declines(at(0, 0))).toBe(false);
    expect(declines(at(0, 0, { button: 1 }))).toBe(true);
    expect(declines(at(0, 0, { target: { nodeId: 'a', noKey: true } }))).toBe(true);
    expect(declines(at(0, 0), { elementsSelectable: false })).toBe(true);
  });

  it('begins once the pointer is further from the press than paneDragThreshold', () => {
    const flow = new Flow({ options: { paneDragThreshold: 5 } }).press(10, 10);
    expect(flow.move(13, 14)).toEqual([]);
    expect(flow.running).toMatchObject({ status: 'pending', marquee: null });
    expect(flow.move(13, 15)).toMatchObject([{ type: 'event', name: 'selectionStart', sample: at(13, 15) }]);
    expect(flow.running.status).toBe('active');
  });

  it('begins with the first movement while the selection key is held', () => {
    const flow = new Flow({ options: { paneDragThreshold: 50, selectionKeyPressed: true } }).press(10, 10);
    expect(flow.move(10, 10)).toEqual([]);
    expect(flow.move(10.5, 10)).toHaveLength(1);
    expect(flow.running.status).toBe('active');
  });

  it('clears the previous selection first, then tells that it began, then selects', () => {
    const flow = new Flow({ selected: { nodeIds: ['a', 'c'], edgeIds: ['bc'] } }).press(50, 50);
    const effects = flow.move(210, 160);
    expect(effects).toEqual([
      live(off('a', 'c'), off('bc')),
      { type: 'event', name: 'selectionStart', detail: null, sample: at(210, 160) },
      live(on('a'), on('ab')),
    ]);
    expect(flow.selected).toEqual({ nodeIds: ['a'], edgeIds: ['ab'] });
  });

  it('gives the same steps for the same inputs, as plain data, and changes no input', () => {
    const { context } = new Flow({ selected: { nodeIds: ['c'], edgeIds: [] } });
    const run = () => {
      const started = selectSession.start({ sample: at(50, 50) }, context);
      return started && selectSession.move(started.state, at(400, 200), context);
    };
    const step = run();
    expect(run()).toEqual(step);
    expect(structuredClone(step)).toEqual(step);
    expect(context.geometry.selected).toEqual({ nodeIds: ['c'], edgeIds: [] });
  });
});

describe('the rectangle', () => {
  it('goes from the press to the pointer in every direction, in screen and in flow space', () => {
    const flow = new Flow();
    flow.viewport = { x: 100, y: 50, zoom: 2 };
    flow.press(200, 150);
    flow.move(300, 250);
    expect(flow.running.marquee).toMatchObject({
      rect: { startX: 50, startY: 50, x: 200, y: 150, width: 100, height: 100 },
      flowRect: { x: 50, y: 50, width: 50, height: 50 },
    });
    flow.move(180, 110);
    expect(flow.running.marquee).toMatchObject({
      rect: { startX: 50, startY: 50, x: 180, y: 110, width: 20, height: 40 },
      flowRect: { x: 40, y: 30, width: 10, height: 20 },
    });
  });

  it('keeps its start at the same flow position when the viewport moves', () => {
    const flow = new Flow().press(100, 100);
    flow.move(200, 200);
    flow.pan({ x: -30, y: 20 });
    expect(flow.running.marquee).toMatchObject({
      rect: { startX: 100, startY: 100, x: 70, y: 120, width: 130, height: 80 },
      flowRect: { x: 100, y: 100, width: 130, height: 80 },
    });
  });
});

describe('what the marquee selects', () => {
  it('selects the nodes it contains in full mode and the ones it overlaps in partial mode', () => {
    const select = (selectionMode: SelectionMode): SelectedIds => {
      const flow = new Flow({ options: { selectionMode } }).press(50, 50);
      flow.move(300, 200);
      return flow.selected;
    };
    expect(select(SelectionMode.Full).nodeIds).toEqual(['a']);
    expect(select(SelectionMode.Partial).nodeIds).toEqual(['a', 'b']);
  });

  it('selects every selectable edge attached to a selected node', () => {
    const flow = new Flow().press(50, 50);
    flow.move(400, 200);
    expect(flow.selected).toEqual({ nodeIds: ['a', 'b'], edgeIds: ['ab', 'bc'] });
  });

  it('skips an edge that is gone while the connection index still names it', () => {
    const flow = new Flow({ edges: [] }).press(50, 50);
    const { context } = flow;
    const geometry = { ...context.geometry, connections: () => [{ edgeId: 'gone' }] };
    const { state } = selectSession.move(flow.running, at(210, 160), { ...context, geometry });
    expect(state.marquee?.selection).toEqual({ nodeIds: ['a'], edgeIds: [] });
  });

  it.each([SelectionMode.Full, SelectionMode.Partial])(
    'never selects a hidden node or one that is not selectable (%s)',
    (selectionMode) => {
      const nodes = [nodeAt('a', 100, 100, { hidden: true }), nodeAt('b', 250, 100, { selectable: false })];
      const flow = new Flow({ nodes, options: { selectionMode } }).press(50, 50);
      flow.move(450, 300);
      expect(flow.selected).toEqual(none);
    },
  );
});

describe('frames', () => {
  it('have no changes and no event while the same nodes are in the rectangle', () => {
    const flow = new Flow().press(50, 50);
    flow.move(210, 160);
    expect(flow.move(220, 170)).toEqual([]);
    expect(flow.move(240, 180)).toEqual([]);
    expect(flow.running.marquee?.rect).toMatchObject({ width: 190, height: 130 });
  });

  it('name only what flipped', () => {
    const flow = new Flow().press(50, 50);
    flow.move(210, 160);
    expect(flow.move(360, 160)).toEqual([live(on('b'), on('bc'))]);
    expect(flow.move(210, 160)).toEqual([live(off('b'), off('bc'))]);
    expect(flow.move(60, 60)).toEqual([live(off('a'), off('ab'))]);
  });

  it('notice another node when the number of nodes stays the same', () => {
    const nodes = [nodeAt('left', 0, 100), nodeAt('right', 300, 100)];
    const flow = new Flow({ nodes, edges: [] }).press(200, 50);
    flow.move(400, 200);
    expect(flow.move(0, 200)).toEqual([live([...off('right'), ...on('left')])]);
  });

  it('leave alone what the application selects meanwhile, until the marquee finds something else', () => {
    const flow = new Flow().press(50, 50);
    flow.move(210, 160);
    flow.nodeIds.add('c');
    flow.edgeIds.add('locked');
    expect(flow.move(220, 170)).toEqual([]);
    expect(flow.move(360, 160)).toEqual([live([...off('c'), ...on('b')], [...off('locked'), ...on('bc')])]);
  });

  it('do not listen to another pointer', () => {
    const flow = new Flow().press(50, 50);
    const pending = flow.running;
    expect(flow.move(400, 300, { pointerId: 2 })).toEqual([]);
    expect(flow.running).toBe(pending);
    flow.move(210, 160);
    const active = flow.running;
    expect(flow.move(400, 300, { pointerId: 2 })).toEqual([]);
    expect(flow.end(400, 300, { pointerId: 2 })).toEqual([]);
    expect(flow.running).toBe(active);
  });
});

describe('ending', () => {
  it('keeps what the last frame selected and says what that is', () => {
    const flow = new Flow().press(50, 50);
    flow.move(210, 160);
    // The pointer goes up where b would be inside as well.
    expect(flow.end(400, 200)).toEqual([
      { type: 'event', name: 'selectionEnd', detail: { nodeIds: ['a'], edgeIds: ['ab'] }, sample: at(400, 200) },
    ]);
    expect(flow.running).toMatchObject({ status: 'ended', marquee: null });
    expect(flow.selected).toEqual({ nodeIds: ['a'], edgeIds: ['ab'] });
  });

  it('was a click when the marquee has not begun', () => {
    const flow = new Flow({ selected: { nodeIds: ['a'], edgeIds: [] } }).press(50, 50);
    expect(flow.end(50, 50)).toEqual([]);
    expect(flow.running.status).toBe('ended');
    expect(flow.selected.nodeIds).toEqual(['a']);
  });

  it('puts the previous selection back when it is cancelled', () => {
    const flow = new Flow({ selected: { nodeIds: ['c'], edgeIds: ['bc'] } }).press(50, 50);
    flow.move(210, 160);
    expect(flow.cancel()).toEqual([
      {
        type: 'changes',
        nodeChanges: [...off('a'), ...on('c')],
        edgeChanges: [...off('ab'), ...on('bc')],
        live: false,
      },
      { type: 'event', name: 'selectionEnd', detail: none, sample: null },
    ]);
    expect(flow.running).toMatchObject({ status: 'cancelled', marquee: null });
  });

  it('changes nothing when it is cancelled before it began', () => {
    const flow = new Flow({ selected: { nodeIds: ['c'], edgeIds: [] } }).press(50, 50);
    expect(flow.cancel()).toEqual([]);
    expect(flow.running.status).toBe('cancelled');
  });

  it('is final', () => {
    const flow = new Flow().press(50, 50);
    flow.end(50, 50);
    const ended = flow.running;
    expect(flow.move(400, 300)).toEqual([]);
    expect(flow.end(400, 300)).toEqual([]);
    expect(flow.pan({ x: 5, y: 5 })).toEqual([]);
    expect(flow.cancel()).toEqual([]);
    expect(flow.running).toBe(ended);
  });
});

describe('auto-pan', () => {
  const options = { autoPanOnSelection: true };
  const requests = (effects: readonly SelectEffect[]): unknown[] =>
    effects.flatMap((effect) => (effect.type === 'autoPan' ? [effect.velocity] : []));

  it('is asked for near the edge of the pane, once per velocity, and stopped away from it', () => {
    const flow = new Flow({ options }).press(200, 200);
    expect(requests(flow.move(300, 200))).toEqual([]);
    expect(requests(flow.move(500, 200))).toEqual([{ x: -15, y: 0 }]);
    expect(requests(flow.move(500, 210))).toEqual([]);
    expect(requests(flow.move(500, 400))).toEqual([{ x: -15, y: -15 }]);
    expect(requests(flow.move(300, 200))).toEqual([null]);
  });

  it('is not asked for while the option is off', () => {
    const flow = new Flow().press(200, 200);
    expect(requests(flow.move(500, 400))).toEqual([]);
  });

  it('stops when the marquee ends or is cancelled', () => {
    for (const finish of ['end', 'cancel'] as const) {
      const flow = new Flow({ options }).press(200, 200);
      flow.move(500, 200);
      expect(requests(finish === 'end' ? flow.end(500, 200) : flow.cancel())).toEqual([null]);
    }
  });

  it('selects the nodes that come under the rectangle while the viewport pans', () => {
    const flow = new Flow({ options }).press(220, 50);
    flow.move(499, 200);
    expect(flow.selected.nodeIds).toEqual(['b']);
    let frames = 0;
    // c ends at 800, which the pointer reaches after 301 pixels.
    while (!flow.nodeIds.has('c') && frames < 100) {
      expect(flow.pan({ x: -15, y: 0 }).every(({ type }) => type === 'changes')).toBe(true);
      frames += 1;
    }
    expect(frames).toBe(21);
    expect(flow.running.marquee?.rect).toMatchObject({ startX: 220, startY: 50 });
    expect(flow.selected.nodeIds).toEqual(['b', 'c']);
  });

  it('does nothing before the marquee begins', () => {
    const flow = new Flow({ options }).press(499, 200);
    expect(flow.pan({ x: 1, y: 0 })).toEqual([]);
    expect(flow.running.status).toBe('pending');
  });
});

describe('a marquee over 10k nodes', () => {
  // One node in the middle of every cell of a grid of 100 by 100. The index chooses cells of 256.
  const cell = 256;
  const nodes = Array.from({ length: 10_000 }, (_, id): InternalNode => {
    const node = nodeAt(String(id), (id % 100) * cell + 64, Math.floor(id / 100) * cell + 64);
    return { ...node, measured: { width: 128, height: 128 } };
  });

  /** Counts the entries whose rectangle is tested and the nodes whose connections are asked for. */
  function counted(index: SpatialIndex<InternalNode>): { flow: Flow; tested: Set<string>; asked: Set<string> } {
    const tested = new Set<string>();
    const asked = new Set<string>();
    index.load(
      nodes.map((node): SpatialEntry<InternalNode> => {
        const { rect, ...entry } = getNodeEntry(node);
        return {
          ...entry,
          get rect() {
            tested.add(node.id);
            return rect;
          },
        };
      }),
    );
    const flow = new Flow({ nodes: [], index, edges: [] });
    const { context } = flow;
    const geometry = {
      ...context.geometry,
      connections: (id: string) => {
        asked.add(id);
        return [];
      },
    };
    Object.defineProperty(flow, 'context', { value: { ...context, geometry } });
    return { flow, tested, asked };
  }

  it('tests no node outside the rectangle', () => {
    const { flow, tested, asked } = counted(new GridIndex());
    flow.press(10 * cell, 20 * cell);
    tested.clear();
    flow.move(15 * cell - 1, 24 * cell - 1);
    const inside = flow.running.marquee?.selection.nodeIds ?? [];
    expect(inside).toHaveLength(20);
    expect([...tested].sort()).toEqual([...inside].sort());
    expect([...asked].sort()).toEqual([...inside].sort());
  });

  it('tests at most the nodes one cell away when a side goes through a cell', () => {
    const { flow, tested } = counted(new GridIndex());
    flow.press(10 * cell + 100, 20 * cell + 100);
    tested.clear();
    flow.move(15 * cell + 100, 24 * cell + 100);
    expect(flow.running.marquee?.selection.nodeIds).toHaveLength(12);
    expect(tested.size).toBe(30);
  });

  it('selects the same with any index', () => {
    const drawn = [new GridIndex<InternalNode>(), new LinearIndex<InternalNode>()].map((index) => {
      const { flow } = counted(index);
      flow.press(300, 300);
      const effects = flow.move(5000, 3000);
      return { effects, state: flow.running };
    });
    expect(drawn[0]?.state.marquee?.selection.nodeIds.length).toBeGreaterThan(100);
    expect(drawn[0]).toEqual(drawn[1]);
  });
});
