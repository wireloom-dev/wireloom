import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';

import { applyNodeChanges } from '../../changes/index.js';
import { indexChildren, resolveNodeGeometry, toInternalNode } from '../../graph/index.js';
import {
  infiniteExtent,
  type InternalNode,
  type Node,
  type NodeChange,
  type NodeGeometry,
  type PointerSample,
  type Viewport,
  type XYPosition,
} from '../../model/index.js';
import { checkProperty } from '../../testing/property.js';
import type { DragModifier, SessionContext } from '../session/index.js';
import { getDragItemExtent, toDragItem } from './drag-items.js';
import {
  dragSession,
  moveNodes,
  snapToGridModifier,
  type DragEffect,
  type DragGeometry,
  type DragOptions,
  type DragState,
} from './index.js';

type Context = SessionContext<DragGeometry, DragOptions>;
type Step = Readonly<{ state: DragState; effects: readonly DragEffect[] }>;

const defaultOptions: DragOptions = {
  nodesDraggable: true,
  nodeDragThreshold: 1,
  multiSelectionActive: false,
  snapToGrid: false,
  snapGrid: [15, 15],
  nodeExtent: infiniteExtent,
  nodeOrigin: [0, 0],
  autoPanOnNodeDrag: false,
  autoPanSpeed: 15,
};

const nodeAt = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: {},
  measured: { width: 100, height: 40 },
  ...more,
});
const groupAt = (id: string, x: number, y: number, more: Partial<Node> = {}): Node =>
  nodeAt(id, x, y, { measured: { width: 300, height: 200 }, width: 300, height: 200, ...more });

const sampleAt = (x: number, y: number, more: Partial<PointerSample> = {}): PointerSample => ({
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  buttons: 1,
  // The pane is not at the corner of the browser viewport.
  client: { x: x + 7, y: y + 9 },
  container: { x, y },
  // Never read: the session converts the point itself, because the viewport can move without the pointer.
  flow: { x: NaN, y: NaN },
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
  target: {},
  ...more,
});

/** The internal nodes, each resolved after its parent. */
function internalNodes(nodes: readonly Node[], options: DragOptions): Map<string, InternalNode> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const resolve = (node: Node): NodeGeometry => {
    const parent = byId.get(node.parentId ?? '');
    return resolveNodeGeometry(node, parent && resolve(parent), {
      nodeOrigin: [...options.nodeOrigin],
      nodeExtent: options.nodeExtent,
      elevateNodesOnSelect: true,
      zIndexMode: 'basic',
    });
  };
  return new Map(nodes.map((node) => [node.id, toInternalNode(node, resolve(node))]));
}

/** A flow that does what a session asks, as the runtime will. */
class Flow {
  readonly options: DragOptions;
  state: DragState | null = null;
  velocity: Readonly<XYPosition> | null = null;

  constructor(
    public nodes: Node[],
    options: Partial<DragOptions> = {},
    public viewport: Viewport = { x: 0, y: 0, zoom: 1 },
  ) {
    this.options = { ...defaultOptions, ...options };
  }

  context(): Context {
    const children = indexChildren(this.nodes);
    return {
      geometry: {
        nodes: internalNodes(this.nodes, this.options),
        children: (id) => children.get(id) ?? [],
        size: { width: 600, height: 400 },
      },
      options: this.options,
      viewport: this.viewport,
    };
  }

  press(nodeId: string | null, x: number, y: number, more?: Partial<PointerSample>): readonly DragEffect[] | null {
    const step = dragSession.start({ nodeId, sample: sampleAt(x, y, more) }, this.context());
    return step && this.take(step);
  }
  move(x: number, y: number, more?: Partial<PointerSample>): readonly DragEffect[] {
    return this.take(dragSession.move(this.active(), sampleAt(x, y, more), this.context()));
  }
  up(x: number, y: number, more?: Partial<PointerSample>): readonly DragEffect[] {
    return this.take(dragSession.end(this.active(), sampleAt(x, y, more), this.context()));
  }
  cancel(): readonly DragEffect[] {
    return this.take(dragSession.cancel(this.active(), this.context()));
  }
  /** Moves the viewport, by what auto-pan asks for when nothing else is given, and ticks. */
  pan(by: Readonly<XYPosition> = this.velocity ?? { x: 0, y: 0 }): readonly DragEffect[] {
    this.viewport = { ...this.viewport, x: this.viewport.x + by.x, y: this.viewport.y + by.y };
    return this.take(dragSession.tick(this.active(), { time: 0, viewportDelta: by }, this.context()));
  }
  remove(...ids: string[]): void {
    this.nodes = this.nodes.filter(({ id }) => !ids.includes(id));
  }

  /** `id x y`, and the size when the node has one of its own. */
  get places(): string {
    return this.nodes
      .map(({ id, position, width, height }) => [id, position.x, position.y, width, height].join(' ').trim())
      .join(', ');
  }

  private active(): DragState {
    if (!this.state) throw new Error('no session');
    return this.state;
  }
  private take({ state, effects }: Step): readonly DragEffect[] {
    this.state = state;
    for (const effect of effects) {
      if (effect.type === 'changes') this.nodes = applyNodeChanges(this.nodes, effect.nodeChanges);
      if (effect.type === 'autoPan') this.velocity = effect.velocity;
    }
    return effects;
  }
}

const eventsOf = (effects: readonly DragEffect[] | null): string[] =>
  (effects ?? []).flatMap((effect) => (effect.type === 'event' ? [effect.name] : []));
const changesOf = (effects: readonly DragEffect[]): readonly NodeChange[] =>
  effects.flatMap((effect) => (effect.type === 'changes' ? effect.nodeChanges : []));
const typesOf = (effects: readonly DragEffect[]): string[] => effects.map(({ type }) => type);
/** The ids of the nodes a drag has taken. */
const taken = (flow: Flow): string[] => flow.state?.drag?.items.map(({ id }) => id) ?? [];

describe('traces of upstream', () => {
  /*
   * Recorded from the XYDrag of @xyflow/system 1.0.1 with d3-drag, driven by mouse events on a bare event
   * target, with the store functions of @xyflow/react around it. Where these traces go, 1.0.1 and the
   * pinned commit are the same. A row is a step, its point in the pane, the nodes after it (position,
   * and size when set) and the events in it. `frame` is an animation frame of auto-pan.
   */
  type Row = readonly [kind: 'down' | 'move' | 'frame' | 'up', x: number, y: number, places: string, events: string];
  type Trace = Readonly<{
    name: string;
    nodeId: string | null;
    viewport: readonly [number, number, number];
    options: Partial<DragOptions>;
    nodes: Node[];
    steps: readonly Row[];
  }>;
  const traces: Trace[] = [
    {
      name: 'one node, zoomed and past a threshold of 5',
      nodeId: 'a',
      viewport: [30, -20, 2],
      options: { nodeDragThreshold: 5 },
      nodes: [nodeAt('a', 10, 20), nodeAt('b', 300, 20)],
      steps: [
        ['down', 60, 30, 'a 10 20, b 300 20', ''],
        ['move', 63, 34, 'a 10 20, b 300 20', ''],
        ['move', 64, 34, 'a 10 20, b 300 20', 'nodeDragStart'],
        ['move', 70, 31, 'a 13 18.5, b 300 20', 'nodeDrag'],
        ['move', 101, 90, 'a 28.5 48, b 300 20', 'nodeDrag'],
        ['move', 101, 90, 'a 28.5 48, b 300 20', ''],
        ['up', 140, 90, 'a 28.5 48, b 300 20', 'nodeDragStop'],
      ],
    },
    {
      name: 'one node on the grid',
      nodeId: 'a',
      viewport: [0, 0, 1],
      options: { snapToGrid: true },
      nodes: [nodeAt('a', 7, 11)],
      steps: [
        ['down', 20, 20, 'a 7 11', ''],
        ['move', 25, 20, 'a 0 15', 'nodeDragStart nodeDrag'],
        ['move', 30, 30, 'a 15 15', 'nodeDrag'],
        ['move', 24, 28, 'a 15 15', ''],
        ['move', 21, 24, 'a 0 15', 'nodeDrag'],
        ['move', 80, 51, 'a 60 45', 'nodeDrag'],
        ['up', 80, 51, 'a 60 45', 'nodeDragStop'],
      ],
    },
    {
      name: 'a selection that keeps its distances on the grid',
      nodeId: 'b',
      viewport: [0, 0, 1],
      options: { snapToGrid: true },
      nodes: [nodeAt('a', 7, 11, { selected: true }), nodeAt('b', 133, 58, { selected: true }), nodeAt('c', 300, 20)],
      steps: [
        ['down', 140, 70, 'a 7 11, b 133 58, c 300 20', ''],
        ['move', 145, 70, 'a 0 15, b 126 62, c 300 20', 'nodeDragStart nodeDrag'],
        ['move', 160, 82, 'a 15 30, b 141 77, c 300 20', 'nodeDrag'],
        ['move', 171, 109, 'a 30 45, b 156 92, c 300 20', 'nodeDrag'],
        ['up', 171, 109, 'a 30 45, b 156 92, c 300 20', 'nodeDragStop'],
      ],
    },
    {
      name: 'the selection box with an extent of the flow',
      nodeId: null,
      viewport: [0, 0, 1],
      options: {
        nodeExtent: [
          [-20, -30],
          [400, 300],
        ],
      },
      nodes: [nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 150, 60, { selected: true })],
      steps: [
        ['down', 50, 20, 'a 0 0, b 150 60', ''],
        ['move', 60, 20, 'a 0 0, b 150 60', 'nodeDragStart selectionDragStart'],
        ['move', 160, 40, 'a 100 20, b 250 80', 'nodeDrag selectionDrag'],
        ['move', 400, 350, 'a 150 200, b 300 260', 'nodeDrag selectionDrag'],
        ['move', 20, 10, 'a -20 -10, b 130 50', 'nodeDrag selectionDrag'],
        ['move', -60, -90, 'a -20 -30, b 130 30', 'nodeDrag selectionDrag'],
        ['up', -60, -90, 'a -20 -30, b 130 30', 'nodeDragStop selectionDragStop'],
      ],
    },
    {
      name: 'a child in its parent',
      nodeId: 'a',
      viewport: [0, 0, 1],
      options: { nodeDragThreshold: 0 },
      nodes: [groupAt('g', 50, 50), nodeAt('a', 10, 10, { parentId: 'g', extent: 'parent' })],
      steps: [
        ['down', 70, 70, 'g 50 50 300 200, a 10 10', 'nodeDragStart'],
        ['move', 90, 80, 'g 50 50 300 200, a 30 20', 'nodeDrag'],
        ['move', 400, 100, 'g 50 50 300 200, a 200 40', 'nodeDrag'],
        ['move', 120, 400, 'g 50 50 300 200, a 60 160', 'nodeDrag'],
        ['move', 0, 0, 'g 50 50 300 200, a 0 0', 'nodeDrag'],
        ['up', 0, 0, 'g 50 50 300 200, a 0 0', 'nodeDragStop'],
      ],
    },
    {
      name: 'a child that expands its parent',
      nodeId: 'a',
      viewport: [0, 0, 1],
      options: {},
      nodes: [
        groupAt('g', 50, 50),
        nodeAt('a', 10, 10, { parentId: 'g', expandParent: true }),
        nodeAt('b', 100, 100, { parentId: 'g' }),
      ],
      steps: [
        ['down', 70, 70, 'g 50 50 300 200, a 10 10, b 100 100', ''],
        ['move', 75, 70, 'g 50 50 300 200, a 10 10, b 100 100', 'nodeDragStart'],
        ['move', 300, 80, 'g 50 50 335 200, a 235 20, b 100 100', 'nodeDrag'],
        ['move', 30, 40, 'g 15 30 370 220, a 0 0, b 135 120', 'nodeDrag'],
        ['move', 20, 70, 'g 5 30 380 220, a 0 30, b 145 120', 'nodeDrag'],
        ['up', 20, 70, 'g 5 30 380 220, a 0 30, b 145 120', 'nodeDragStop'],
      ],
    },
    {
      name: 'auto-pan to the right and down',
      nodeId: 'a',
      viewport: [0, 0, 2],
      options: { autoPanOnNodeDrag: true, autoPanSpeed: 16 },
      nodes: [nodeAt('a', 100, 100)],
      steps: [
        ['down', 250, 250, 'a 100 100', ''],
        ['move', 260, 250, 'a 100 100', 'nodeDragStart'],
        ['move', 300, 260, 'a 120 105', 'nodeDrag'],
        ['move', 590, 260, 'a 265 105', 'nodeDrag'],
        ['frame', 0, 0, 'a 271 105', 'nodeDrag'],
        ['frame', 0, 0, 'a 277 105', 'nodeDrag'],
        ['move', 590, 380, 'a 277 165', 'nodeDrag'],
        ['frame', 0, 0, 'a 283 169', 'nodeDrag'],
        ['frame', 0, 0, 'a 289 173', 'nodeDrag'],
        ['move', 300, 200, 'a 144 83', 'nodeDrag'],
        ['frame', 0, 0, 'a 144 83', ''],
        ['up', 300, 200, 'a 144 83', 'nodeDragStop'],
      ],
    },
  ];

  it.each(traces)('$name', ({ nodeId, viewport: [x, y, zoom], options, nodes, steps }) => {
    const flow = new Flow(nodes, options, { x, y, zoom });
    const replayed = steps.map(([kind, px, py]): Row => {
      const step = {
        down: () => flow.press(nodeId, px, py),
        move: () => flow.move(px, py),
        frame: () => flow.pan(),
        up: () => flow.up(px, py),
      };
      const effects = step[kind]();
      return [kind, px, py, flow.places, eventsOf(effects).join(' ')];
    });
    expect(replayed).toEqual(steps);
  });
});

describe('the state machine', () => {
  it('gives the same steps for the same inputs, as plain data, and changes no input', () => {
    const freeze = <T>(value: T): T => {
      if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
        Object.freeze(value);
        Object.values(value).forEach(freeze);
        if (value instanceof Map) value.forEach(freeze);
      }
      return value;
    };
    const run = (): Step[] => {
      const flow = new Flow([
        groupAt('g', 50, 50),
        nodeAt('a', 10, 10, { parentId: 'g', expandParent: true }),
        nodeAt('b', 100, 100, { parentId: 'g' }),
      ]);
      const context = freeze(flow.context());
      const started = freeze(dragSession.start({ nodeId: 'a', sample: sampleAt(70, 70) }, context));
      if (!started) throw new Error('declined');
      const moved = freeze(dragSession.move(started.state, sampleAt(20, 60), context));
      const ticked = freeze(
        dragSession.tick(
          moved.state,
          { time: 0, viewportDelta: { x: 9, y: 0 } },
          { ...context, viewport: { x: 9, y: 0, zoom: 1 } },
        ),
      );
      return [
        started,
        moved,
        ticked,
        dragSession.end(ticked.state, sampleAt(20, 60), context),
        dragSession.cancel(ticked.state, context),
      ];
    };
    const steps = run();
    expect(steps.map(({ state }) => state.status)).toEqual(['pending', 'active', 'active', 'ended', 'cancelled']);
    expect(run()).toEqual(steps);
    expect(structuredClone(steps)).toEqual(steps);
  });

  it('listens to the pointer that started it only', () => {
    const flow = new Flow([nodeAt('a', 0, 0)]);
    flow.press('a', 10, 10);
    const second = { pointerId: 2 };
    expect(flow.move(90, 90, second)).toEqual([]);
    expect(flow.up(90, 90, second)).toEqual([]);
    expect(flow.state?.status).toBe('pending');
    flow.move(20, 10);
    expect(flow.move(90, 90, second)).toEqual([]);
    expect(flow.up(90, 90, second)).toEqual([]);
    expect(flow.state?.status).toBe('active');
  });

  it.each(['up', 'cancel'] as const)('does nothing more after %s', (last) => {
    const flow = new Flow([nodeAt('a', 0, 0)]);
    flow.press('a', 10, 10);
    flow.move(20, 10);
    flow[last](20, 10);
    const { state } = flow;
    expect([flow.move(50, 50), flow.up(50, 50), flow.cancel(), flow.pan({ x: 5, y: 5 })]).toEqual([[], [], [], []]);
    expect(flow.state).toBe(state);
  });

  it('does the same work per frame however many other nodes there are', () => {
    /** Counts what is read, and fails when somebody goes through all nodes. */
    class CountingMap extends Map<string, InternalNode> {
      reads = 0;
      override get(id: string): InternalNode | undefined {
        this.reads += 1;
        return super.get(id);
      }
      override has(id: string): boolean {
        this.reads += 1;
        return super.has(id);
      }
    }
    const readsWith = (others: number): number => {
      const dragged = Array.from({ length: 1000 }, (_, index) =>
        nodeAt(`d${String(index)}`, index, index, {
          selected: true,
          ...(index % 2 && { parentId: 'g', expandParent: true }),
        }),
      );
      const rest = Array.from({ length: others }, (_, index) => nodeAt(`o${String(index)}`, 0, 0));
      const flow = new Flow([groupAt('g', 0, 0), ...dragged, ...rest], {
        snapToGrid: true,
        autoPanOnNodeDrag: true,
        modifiers: [(positions) => positions],
      });
      flow.press(null, 300, 200);
      flow.move(310, 200);
      const context = flow.context();
      const nodes = new CountingMap(context.geometry.nodes);
      for (const all of ['values', 'keys', 'entries', 'forEach', Symbol.iterator] as const) {
        vi.spyOn(nodes, all).mockImplementation(() => {
          throw new Error('goes through all nodes');
        });
      }
      if (!flow.state) throw new Error('no session');
      const counting = { ...context, geometry: { ...context.geometry, nodes } };
      // To the top left, so that the parent moves too, and near the edge.
      const { effects } = dragSession.move(flow.state, sampleAt(10, 10), counting);
      expect(typesOf(effects)).toEqual(['changes', 'event', 'event', 'autoPan']);
      return nodes.reads;
    };
    expect(readsWith(10_000)).toBe(readsWith(0));
  });
});

describe('which nodes move', () => {
  const selected = { selected: true };

  it.each([
    ['another button', { button: 2 }],
    ['a part that does not drag', { target: { nodeId: 'a', noDrag: true } }],
  ])('declines %s', (_, more) => {
    expect(new Flow([nodeAt('a', 0, 0)]).press('a', 10, 10, more)).toBeNull();
  });

  it('declines a node that is unknown, and a box with nothing in it once the drag would begin', () => {
    const flow = new Flow([nodeAt('a', 0, 0), nodeAt('b', 0, 0, { selected: true, draggable: false })], {
      nodeDragThreshold: 0,
    });
    expect(flow.press('missing', 10, 10)).toBeNull();
    expect(flow.press(null, 10, 10)).toBeNull();
  });

  it.each([
    [undefined, true, true],
    [undefined, false, false],
    [true, false, true],
    [false, true, false],
  ])('with draggable %s and nodesDraggable %s: %s', (draggable, nodesDraggable, moves) => {
    const node = nodeAt('a', 0, 0, draggable === undefined ? {} : { draggable });
    expect(new Flow([node], { nodesDraggable }).press('a', 10, 10) !== null).toBe(moves);
  });

  it('moves every selected node that can be dragged with a selected one', () => {
    const flow = new Flow([
      nodeAt('a', 0, 0, selected),
      nodeAt('b', 200, 0, selected),
      nodeAt('c', 400, 0),
      nodeAt('d', 600, 0, { ...selected, draggable: false }),
    ]);
    flow.press('b', 210, 10);
    flow.move(220, 10);
    flow.move(230, 15);
    expect(flow.places).toBe('a 10 5, b 210 5, c 400 0, d 600 0');
  });

  it('moves an unselected node alone, and with the selection while the multi-selection key is held', () => {
    const nodes = [nodeAt('a', 0, 0, selected), nodeAt('b', 200, 0)];
    const alone = new Flow(nodes, { nodeDragThreshold: 0 });
    alone.press('b', 210, 10);
    expect(taken(alone)).toEqual(['b']);
    const together = new Flow(nodes, { nodeDragThreshold: 0, multiSelectionActive: true });
    together.press('b', 210, 10);
    expect(taken(together)).toEqual(['a', 'b']);
  });

  it('does not move a child a second time', () => {
    const nodes = [
      groupAt('g', 0, 0, selected),
      nodeAt('a', 10, 10, { ...selected, parentId: 'g' }),
      nodeAt('b', 10, 10, { ...selected, parentId: 'a' }),
    ];
    const flow = new Flow(nodes);
    flow.press('b', 30, 30);
    flow.move(40, 30);
    const effects = flow.move(50, 30);
    expect(flow.places).toBe('g 10 0 300 200, a 10 10, b 10 10');
    // The event is about the pressed node all the same.
    expect(effects.at(-1)).toMatchObject({
      detail: { node: { id: 'b', position: { x: 10, y: 10 } }, nodes: [{ id: 'g' }] },
    });
  });

  it('does not move a selected child a second time with a parent that is only pressed', () => {
    const flow = new Flow([groupAt('g', 0, 0), nodeAt('a', 10, 10, { ...selected, parentId: 'g' })], {
      multiSelectionActive: true,
      nodeDragThreshold: 0,
    });
    flow.press('g', 200, 100);
    expect(taken(flow)).toEqual(['g']);
  });
});

describe('the threshold', () => {
  it('begins beyond the distance, not at it, whatever the zoom', () => {
    for (const zoom of [0.1, 1, 8]) {
      const flow = new Flow([nodeAt('a', 0, 0)], { nodeDragThreshold: 5 }, { x: 0, y: 0, zoom });
      expect(flow.press('a', 1, 1)).toEqual([]);
      expect(flow.move(4, 5)).toEqual([]);
      expect(flow.state?.status).toBe('pending');
      expect(eventsOf(flow.move(4, 5.1))).toEqual(['nodeDragStart']);
    }
  });

  it('measures client coordinates', () => {
    const flow = new Flow([nodeAt('a', 0, 0)], { nodeDragThreshold: 5 });
    flow.press('a', 10, 10);
    expect(flow.move(90, 90, { client: { x: 17, y: 19 } })).toEqual([]);
    expect(eventsOf(flow.move(10, 10, { client: { x: 97, y: 19 } }))).toEqual(['nodeDragStart']);
  });

  it('begins with the press when it is 0', () => {
    const flow = new Flow([nodeAt('a', 0, 0)], { nodeDragThreshold: 0 });
    expect(eventsOf(flow.press('a', 10, 10))).toEqual(['nodeDragStart']);
    flow.move(11, 10);
    expect(flow.places).toBe('a 1 0');
  });

  it.each(['up', 'cancel'] as const)('has no effect when %s comes first', (last) => {
    const flow = new Flow([nodeAt('a', 0, 0)]);
    flow.press('a', 10, 10);
    expect(flow[last](10, 10)).toEqual([]);
    expect(flow.state?.status).toBe(last === 'up' ? 'ended' : 'cancelled');
  });

  it('ends without an effect when there is nothing left to take', () => {
    const removed = new Flow([nodeAt('a', 0, 0)]);
    removed.press('a', 10, 10);
    removed.remove('a');
    expect(removed.move(50, 50)).toEqual([]);
    expect(removed.state?.status).toBe('ended');
    const empty = new Flow([nodeAt('a', 0, 0)]);
    empty.press(null, 10, 10);
    expect(empty.move(50, 50)).toEqual([]);
    expect(empty.state?.status).toBe('ended');
  });
});

describe('modifiers', () => {
  const at = (entries: Record<string, [number, number]>): Map<string, XYPosition> =>
    new Map(Object.entries(entries).map(([id, [x, y]]) => [id, { x, y }]));
  const context = { nodes: new Map(), startPositions: new Map(), pointer: null, viewport: { x: 0, y: 0, zoom: 1 } };

  it('snaps one node to the grid and several by the offset of the first', () => {
    const snap = snapToGridModifier([10, 20]);
    expect(snap(at({ a: [14, 31] }), context)).toEqual(at({ a: [10, 40] }));
    expect(snap(at({ a: [14.5, 31], b: [3.25, 3] }), context)).toEqual(at({ a: [10, 40], b: [-1, 12] }));
  });

  it('runs the grid, then the modifiers in their order, then the extents', () => {
    const seen: [string, XYPosition | undefined][] = [];
    const add =
      (name: string, x: number): DragModifier =>
      (positions) => {
        seen.push([name, positions.get('a')]);
        return new Map(Array.from(positions, ([id, position]) => [id, { ...position, x: position.x + x }]));
      };
    const flow = new Flow([nodeAt('a', 0, 0)], {
      snapToGrid: true,
      modifiers: [add('first', 1), add('second', 1000)],
      nodeExtent: [
        [0, 0],
        [500, 500],
      ],
      nodeDragThreshold: 0,
    });
    flow.press('a', 0, 0);
    flow.move(20, 10);
    expect(seen).toEqual([
      ['first', { x: 15, y: 15 }],
      ['second', { x: 16, y: 15 }],
    ]);
    expect(flow.places).toBe('a 400 15');
  });

  it('gets the session context, and keeps the proposed position of a node that is left out', () => {
    const modifier = vi.fn<DragModifier>(
      () =>
        new Map([
          ['b', { x: 1, y: 2 }],
          ['other', { x: 0, y: 0 }],
        ]),
    );
    const nodes = [nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 200, 0, { selected: true })];
    const flow = new Flow(nodes, { modifiers: [modifier] }, { x: 0, y: 0, zoom: 2 });
    flow.press('a', 0, 0);
    flow.move(10, 0);
    flow.move(20, 0);
    flow.move(40, 0);
    expect(flow.places).toBe('a 15 0, b 1 2');
    const [positions, seen] = modifier.mock.lastCall ?? [];
    expect(positions).toEqual(at({ a: [15, 0], b: [215, 0] }));
    expect(seen).toMatchObject({ pointer: { x: 20, y: 0 }, viewport: { zoom: 2 } });
    expect(seen?.startPositions).toEqual(at({ a: [0, 0], b: [200, 0] }));
    // The nodes as they were before this step.
    expect(seen?.nodes.get('a')?.position).toEqual({ x: 5, y: 0 });
  });
});

describe('extents', () => {
  /*
   * The rules of `getDragItemExtent` at the pin: the extent of the flow stays as it is for a single node
   * and for one with an extent of its own; in a group each corner moves by the distance between that
   * corner of the node and the same corner of the box around the group.
   */
  const internal = (node: Node): InternalNode => {
    const found = internalNodes([node], defaultOptions).get(node.id);
    if (!found) throw new Error('not there');
    return found;
  };
  const itemOf = (node: Node) => toDragItem(internal(node), { x: 0, y: 0 });
  const nodeExtent = [
    [-100, -200],
    [1000, 2000],
  ] as [[number, number], [number, number]];

  it('shifts the extent of the flow by the place of a node in its group', () => {
    const box = { x: 0, y: 10, x2: 400, y2: 300 };
    expect(getDragItemExtent(itemOf(nodeAt('a', 50, 30)), box, nodeExtent)).toEqual([
      [-100 + 50, -200 + 20],
      [1000 - 250, 2000 - 230],
    ]);
    expect(getDragItemExtent(itemOf(nodeAt('a', 0, 10)), { x: 0, y: 10, x2: 100, y2: 50 }, nodeExtent)).toEqual(
      nodeExtent,
    );
  });

  it('leaves it alone for a single node and for a node with an extent of its own', () => {
    const box = { x: 0, y: 0, x2: 400, y2: 300 };
    expect(getDragItemExtent(itemOf(nodeAt('a', 50, 30)), null, nodeExtent)).toBe(nodeExtent);
    expect(getDragItemExtent(itemOf(nodeAt('a', 50, 30, { extent: 'parent' })), box, nodeExtent)).toBe(nodeExtent);
    expect(getDragItemExtent(itemOf(nodeAt('a', 50, 30, { extent: infiniteExtent })), box, nodeExtent)).toBe(
      nodeExtent,
    );
  });

  it('stops a group as one, inside the extent and in shape, wherever the pointer goes', async () => {
    const whole = (min: number, max: number): fc.Arbitrary<number> => fc.integer({ min, max });
    const place = fc.record({ x: whole(0, 400), y: whole(0, 400) });
    await checkProperty(
      fc.property(
        fc.array(place, { minLength: 2, maxLength: 6 }),
        fc.array(fc.record({ x: whole(-2000, 2000), y: whole(-2000, 2000) }), { minLength: 1, maxLength: 5 }),
        (places, path) => {
          const nodes = places.map(({ x, y }, index) => nodeAt(`n${String(index)}`, x, y, { selected: true }));
          const flow = new Flow(nodes, {
            nodeExtent: [
              [-50, -60],
              [700, 800],
            ],
            nodeDragThreshold: 0,
          });
          const x = places.map((at) => at.x);
          const y = places.map((at) => at.y);
          const within = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);
          flow.press(null, 0, 0);
          for (const to of path) {
            flow.move(to.x, to.y);
            const dx = within(to.x, -50 - Math.min(...x), 700 - 100 - Math.max(...x));
            const dy = within(to.y, -60 - Math.min(...y), 800 - 40 - Math.max(...y));
            expect(flow.nodes.map(({ position }) => position)).toEqual(
              places.map((at) => ({ x: at.x + dx, y: at.y + dy })),
            );
          }
        },
      ),
    );
  });

  it('holds a node with an extent of its own in that one, also in a group', () => {
    const own = {
      selected: true,
      extent: [
        [0, 0],
        [150, 150],
      ] as [[number, number], [number, number]],
    };
    const flow = new Flow([nodeAt('a', 0, 0, own), nodeAt('b', 200, 0, { selected: true })], { nodeDragThreshold: 0 });
    flow.press('b', 200, 0);
    flow.move(300, 0);
    expect(flow.places).toBe('a 50 0, b 300 0');
  });

  it('reports a parent extent without a parent', () => {
    const onError = vi.fn();
    const flow = new Flow([nodeAt('a', 0, 0, { extent: 'parent' })], { onError, nodeDragThreshold: 0 });
    flow.press('a', 0, 0);
    flow.move(5, 0);
    expect(onError.mock.calls.map(([code]: unknown[]) => code)).toEqual(['005']);
    expect(flow.places).toBe('a 5 0');
  });

  it('expands nothing without a parent, and ignores a child that is not there', () => {
    const orphan = new Flow([nodeAt('a', 0, 0, { parentId: 'missing', expandParent: true })], { nodeDragThreshold: 0 });
    orphan.press('a', 0, 0);
    expect(changesOf(orphan.move(9, 0))).toEqual([
      { id: 'a', type: 'position', position: { x: 9, y: 0 }, dragging: true },
    ]);

    const context = new Flow([groupAt('g', 0, 0), nodeAt('a', 0, 0, { parentId: 'g', expandParent: true })]).context();
    const geometry = { ...context.geometry, children: () => ['a', 'missing'] };
    expect(moveNodes(['a'], { x: -10, y: 0 }, { ...context, geometry }).map(({ id, type }) => `${id} ${type}`)).toEqual(
      ['a position', 'g position', 'g dimensions'],
    );
  });
});

describe('auto-pan', () => {
  const options = { autoPanOnNodeDrag: true, nodeDragThreshold: 0 };
  /** The velocity asked for in a step; `undefined` when the step says nothing about it. */
  const asked = (effects: readonly DragEffect[]) => effects.find((effect) => effect.type === 'autoPan')?.velocity;
  const parent = () => [groupAt('g', 100, 100), nodeAt('a', 10, 10, { parentId: 'g', extent: 'parent' as const })];

  it('asks for a velocity near the edge, once, and takes it back', () => {
    const flow = new Flow([nodeAt('a', 100, 100)], options);
    flow.press('a', 110, 110);
    expect(asked(flow.move(300, 200))).toBeUndefined();
    expect(asked(flow.move(600, 200))).toEqual({ x: -15, y: 0 });
    expect(asked(flow.move(600, 210))).toBeUndefined();
    expect(asked(flow.move(300, 200))).toBeNull();
  });

  it('keeps the nodes under the pointer while the viewport moves', () => {
    const flow = new Flow([nodeAt('a', 100, 100)], options, { x: 0, y: 0, zoom: 2 });
    flow.press('a', 210, 210);
    flow.move(600, 210);
    expect(flow.places).toBe('a 295 100');
    // By less than was asked for, as at the end of the canvas.
    const effects = flow.pan({ x: -8, y: 0 });
    expect(flow.places).toBe('a 299 100');
    expect(effects.find((effect) => effect.type === 'event')).toMatchObject({ name: 'nodeDrag', sample: null });
    // Not at all.
    expect(flow.pan({ x: 0, y: 0 })).toEqual([]);
    expect(flow.places).toBe('a 299 100');
  });

  it('pans a blocked child only along the axis on which it can still move', () => {
    const flow = new Flow(parent(), options);
    flow.press('a', 120, 120);
    // The right side of the parent is at 400, its bottom at 300.
    expect(asked(flow.move(600, 200))).toBeUndefined();
    expect(flow.places).toBe('g 100 100 300 200, a 200 90');
    expect(asked(flow.move(600, 0))).toBeUndefined();
    expect(flow.places).toBe('g 100 100 300 200, a 200 0');
    const low = new Flow(parent(), options, { x: 200, y: 150, zoom: 1 });
    low.press('a', 320, 270);
    // Right of the parent, but still above its bottom.
    expect(asked(low.move(600, 399))).toEqual({ x: 0, y: -14.625 });
  });

  it('pans for a parent that is dragged itself, and for a group while one of its nodes can move', () => {
    const own = new Flow(parent(), options);
    own.press('g', 120, 120);
    expect(asked(own.move(600, 200))).toEqual({ x: -15, y: 0 });
    const group = new Flow([nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 150, 0, { selected: true })], {
      ...options,
      nodeExtent: [
        [0, 0],
        [700, 100],
      ],
    });
    group.press(null, 10, 60);
    // The group is 250 wide and has 450 to go.
    expect(asked(group.move(570, 60))).toBeUndefined();
    group.move(300, 60);
    group.viewport = { x: 300, y: 0, zoom: 1 };
    group.pan({ x: 0, y: 0 });
    expect(asked(group.move(600, 60))).toEqual({ x: -15, y: 0 });
  });

  it('stops when the option is switched off', () => {
    const flow = new Flow([nodeAt('a', 100, 100)], options);
    flow.press('a', 110, 110);
    flow.move(600, 200);
    if (!flow.state) throw new Error('no session');
    const context = flow.context();
    const off = { ...context, options: { ...context.options, autoPanOnNodeDrag: false } };
    expect(dragSession.tick(flow.state, { time: 0, viewportDelta: { x: 0, y: 0 } }, off).effects).toEqual([
      { type: 'autoPan', velocity: null },
    ]);
  });

  it.each([
    ['the pointer goes up', (flow: Flow) => flow.up(600, 200)],
    ['the drag is cancelled', (flow: Flow) => flow.cancel()],
    [
      'the node disappears',
      (flow: Flow) => {
        flow.remove('a');
        return flow.pan();
      },
    ],
  ])('stops when %s', (_, stop) => {
    const flow = new Flow([nodeAt('a', 100, 100)], options);
    flow.press('a', 110, 110);
    flow.move(600, 200);
    expect(flow.velocity).not.toBeNull();
    expect(stop(flow).at(-1)).toEqual({ type: 'autoPan', velocity: null });
  });
});

describe('what a drag reports', () => {
  const nodes = [nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 200, 0, { selected: true })];
  const position = (id: string, x: number, y: number, dragging: boolean) => ({
    id,
    type: 'position',
    position: { x, y },
    dragging,
  });

  it('gives live changes, then final ones, with the events after them', () => {
    const flow = new Flow(nodes);
    flow.press('b', 210, 10);
    const [a, b] = nodes;
    const first = sampleAt(215, 10);
    expect(flow.move(215, 10)).toEqual([
      {
        type: 'event',
        name: 'nodeDragStart',
        detail: {
          node: { ...b, dragging: true },
          nodes: [
            { ...a, dragging: true },
            { ...b, dragging: true },
          ],
        },
        sample: first,
      },
    ]);
    const moved = flow.move(220, 13);
    expect(moved[0]).toEqual({
      type: 'changes',
      nodeChanges: [position('a', 5, 3, true), position('b', 205, 3, true)],
      edgeChanges: [],
      live: true,
    });
    expect(moved.slice(1)).toEqual([
      {
        type: 'event',
        name: 'nodeDrag',
        detail: {
          node: { ...b, position: { x: 205, y: 3 }, dragging: true },
          nodes: [
            { ...a, position: { x: 5, y: 3 }, dragging: true },
            { ...b, position: { x: 205, y: 3 }, dragging: true },
          ],
        },
        sample: sampleAt(220, 13),
      },
    ]);
    const ended = flow.up(400, 400);
    expect(ended[0]).toEqual({
      type: 'changes',
      nodeChanges: [position('a', 5, 3, false), position('b', 205, 3, false)],
      edgeChanges: [],
      live: false,
    });
    expect(ended[1]).toMatchObject({
      name: 'nodeDragStop',
      detail: { node: { id: 'b', dragging: false }, nodes: [{ dragging: false }, { dragging: false }] },
      sample: sampleAt(400, 400),
    });
  });

  it('reports a drag of the box for its first node and for the selection', () => {
    const flow = new Flow(nodes);
    flow.press(null, 210, 10);
    const [node, selection] = flow.move(215, 10);
    expect(node).toMatchObject({
      name: 'nodeDragStart',
      detail: { node: { id: 'a' }, nodes: [{ id: 'a' }, { id: 'b' }] },
    });
    expect(selection).toMatchObject({ name: 'selectionDragStart', detail: { nodes: [{ id: 'a' }, { id: 'b' }] } });
    expect(eventsOf(flow.move(220, 10))).toEqual(['nodeDrag', 'selectionDrag']);
    expect(eventsOf(flow.up(220, 10))).toEqual(['nodeDragStop', 'selectionDragStop']);
  });

  it('reports nothing for a frame without a movement, and no change for a drag without any', () => {
    const flow = new Flow([nodeAt('a', 0, 0)], {
      nodeExtent: [
        [0, 0],
        [100, 40],
      ],
    });
    flow.press('a', 10, 10);
    flow.move(20, 10);
    expect(flow.move(50, 50)).toEqual([]);
    expect(typesOf(flow.up(50, 50))).toEqual(['event']);
  });
});

describe('a drag that does not end well', () => {
  const start = () => [
    // Measured only: the size attributes that growing sets have to go away again.
    nodeAt('g', 50, 50, { measured: { width: 300, height: 200 } }),
    nodeAt('a', 10, 10, { parentId: 'g', expandParent: true, dragging: false }),
    nodeAt('b', 100, 100, { parentId: 'g' }),
  ];

  it('restores every start position and what the parent did', () => {
    const flow = new Flow(start());
    flow.press('a', 70, 70);
    flow.move(75, 70);
    flow.move(400, 70);
    flow.move(20, 20);
    expect(flow.nodes).not.toEqual(start());
    const [changes, ...others] = flow.cancel();
    expect(changes).toMatchObject({ type: 'changes', live: false });
    expect(others).toEqual([]);
    expect(flow.nodes).toEqual(start());
    expect(flow.state?.status).toBe('cancelled');
  });

  it('restores nothing when nothing moved', () => {
    const flow = new Flow([nodeAt('a', 0, 0)], { nodeDragThreshold: 0 });
    flow.press('a', 10, 10);
    expect(flow.cancel()).toEqual([]);
  });

  it('names no missing node when it is cancelled', () => {
    const flow = new Flow(
      [...start(), nodeAt('c', 0, 300, { selected: true }), nodeAt('d', 200, 300, { selected: true })],
      {
        multiSelectionActive: true,
      },
    );
    flow.press('a', 70, 70);
    flow.move(75, 70);
    flow.move(20, 20);
    flow.remove('b', 'c');
    expect(new Set(changesOf(flow.cancel()).map(({ id }) => id))).toEqual(new Set(['a', 'd', 'g']));
    const gone = new Flow([nodeAt('a', 0, 0)], { nodeDragThreshold: 0 });
    gone.press('a', 10, 10);
    gone.move(20, 10);
    gone.remove('a');
    expect(gone.cancel()).toEqual([]);
  });

  it.each([
    ['a move', (flow: Flow) => flow.move(60, 60)],
    ['a tick', (flow: Flow) => flow.pan({ x: 5, y: 0 })],
    ['the end', (flow: Flow) => flow.up(60, 60)],
  ])('ends at %s when the pressed node is gone, and leaves the others where they are', (_, next) => {
    const flow = new Flow([nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 200, 0, { selected: true })]);
    flow.press('a', 10, 10);
    flow.move(20, 10);
    flow.move(30, 10);
    flow.remove('a');
    expect(next(flow)).toEqual([
      {
        type: 'changes',
        nodeChanges: [{ id: 'b', type: 'position', position: { x: 210, y: 0 }, dragging: false }],
        edgeChanges: [],
        live: false,
      },
    ]);
    expect(flow.state?.status).toBe('ended');
  });

  it('ends without a change when nothing moved or nothing is left', () => {
    const still = new Flow([nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 200, 0, { selected: true })]);
    still.press('a', 10, 10);
    still.move(20, 10);
    still.remove('a');
    expect(still.move(30, 10)).toEqual([]);
    const gone = new Flow([nodeAt('a', 0, 0, { selected: true })]);
    gone.press(null, 10, 10);
    gone.move(20, 10);
    gone.move(30, 10);
    gone.remove('a');
    expect(gone.move(40, 10)).toEqual([]);
    expect(gone.state?.status).toBe('ended');
  });

  it('goes on with the others when one that was not pressed is gone', () => {
    const flow = new Flow([nodeAt('a', 0, 0, { selected: true }), nodeAt('b', 200, 0, { selected: true })]);
    flow.press('a', 10, 10);
    flow.move(20, 10);
    flow.move(30, 10);
    flow.remove('b');
    expect(changesOf(flow.move(40, 10)).map(({ id }) => id)).toEqual(['a']);
    expect(changesOf(flow.up(40, 10)).map(({ id }) => id)).toEqual(['a']);
    expect(flow.places).toBe('a 20 0');
  });
});

describe('moveNodes', () => {
  const move = (flow: Flow, ids: string[], x: number, y: number): string => {
    flow.nodes = applyNodeChanges(flow.nodes, moveNodes(ids, { x, y }, flow.context()));
    return flow.places;
  };

  it('gives one change per node, without a pointer and without a session', () => {
    const flow = new Flow([nodeAt('a', 0, 0), nodeAt('b', 200, 0), nodeAt('c', 400, 0)]);
    expect(moveNodes(['a', 'c'], { x: 5, y: -5 }, flow.context())).toEqual([
      { id: 'a', type: 'position', position: { x: 5, y: -5 }, dragging: false },
      { id: 'c', type: 'position', position: { x: 405, y: -5 }, dragging: false },
    ]);
  });

  it('gives the modifiers no pointer', () => {
    const modifier = vi.fn<DragModifier>((positions) => positions);
    const flow = new Flow([nodeAt('a', 1, 2)], { modifiers: [modifier] });
    expect(move(flow, ['a'], 5, 0)).toBe('a 6 2');
    expect(modifier.mock.lastCall?.[1]).toMatchObject({
      pointer: null,
      startPositions: new Map([['a', { x: 1, y: 2 }]]),
    });
  });

  it('leaves out what cannot be dragged, what is unknown, and what moves with its parent', () => {
    const flow = new Flow([
      groupAt('g', 0, 0),
      nodeAt('a', 10, 10, { parentId: 'g' }),
      nodeAt('b', 500, 0, { draggable: false }),
      nodeAt('c', 5, 5, { parentId: 'b' }),
    ]);
    expect(move(flow, ['g', 'a', 'b', 'c', 'missing'], 5, 0)).toBe('g 5 0 300 200, a 10 10, b 500 0, c 10 5');
    expect(moveNodes(['b'], { x: 5, y: 0 }, flow.context())).toEqual([]);
  });

  it('gives no change when no node moves', () => {
    const flow = new Flow([nodeAt('a', 0, 0)], {
      nodeExtent: [
        [0, 0],
        [100, 40],
      ],
    });
    expect(moveNodes(['a'], { x: 5, y: 0 }, flow.context())).toEqual([]);
  });

  it('lands where a drag by the same distance lands', async () => {
    const step = fc.integer({ min: -300, max: 300 });
    await checkProperty(
      fc.property(fc.record({ x: step, y: step }), fc.boolean(), fc.boolean(), (delta, snapToGrid, limited) => {
        const nodes = [
          groupAt('g', 50, 50),
          nodeAt('a', 10, 10, { selected: true, parentId: 'g', extent: 'parent' }),
          nodeAt('b', 33, 100, { selected: true, parentId: 'g', expandParent: true }),
          nodeAt('c', 401, 77, { selected: true }),
          nodeAt('d', 40, 60, { parentId: 'g' }),
        ];
        const options: Partial<DragOptions> = {
          snapToGrid,
          nodeDragThreshold: 0,
          nodeExtent: limited
            ? [
                [-100, -100],
                [600, 500],
              ]
            : infiniteExtent,
        };
        const dragged = new Flow(nodes, options);
        dragged.press(null, 0, 0);
        dragged.move(delta.x, delta.y);
        const moved = new Flow(nodes, options);
        // A pointer on the grid holds the nodes until it leaves its cell; the keyboard has no pointer.
        fc.pre(dragged.nodes !== nodes);
        expect(move(moved, ['a', 'b', 'c'], delta.x, delta.y)).toBe(dragged.places);
      }),
    );
  });
});
