import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { applyNodeChanges } from '../../changes/index.js';
import { getChildIds, indexChildren, resolveNodeGeometry, toInternalNode } from '../../graph/index.js';
import {
  defaults,
  infiniteExtent,
  type ControlPosition,
  type InternalNode,
  type KeySample,
  type Node,
  type NodeChange,
  type NodeGeometry,
  type NodeOrigin,
  type PointerSample,
  type Rect,
  type ResizeParamsWithDirection,
  type XYPosition,
} from '../../model/index.js';
import { checkProperty } from '../../testing/property.js';
import type { SessionContext } from '../session/index.js';
import { getControlDirection, getDimensionsAfterResize } from './dimensions.js';
import {
  resizeNode,
  resizeSession,
  type ResizeEffect,
  type ResizeGeometry,
  type ResizeModifier,
  type ResizeOptions,
  type ResizeState,
} from './index.js';

type Context = SessionContext<ResizeGeometry, ResizeOptions>;
type Step = Readonly<{ state: ResizeState; effects: readonly ResizeEffect[] }>;

const controls: readonly ControlPosition[] = [
  'top',
  'right',
  'bottom',
  'left',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
];

/** A node of 100 by 60 that has been measured and has no size of its own. */
const nodeAt = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  data: {},
  position: { x, y },
  measured: { width: 100, height: 60 },
  ...more,
});

/** The flow around a list of nodes. A parent comes before its children. */
function contextOf(
  nodes: readonly Node[],
  options: Partial<ResizeOptions> = {},
  viewport: Context['viewport'] = { x: 0, y: 0, zoom: 1 },
): Context {
  const { nodeOrigin = defaults.nodeOrigin } = options;
  const index = indexChildren(nodes);
  const geometries = new Map<string, NodeGeometry>();
  const internals = new Map<string, InternalNode>();
  for (const node of nodes) {
    const parent = node.parentId === undefined ? undefined : geometries.get(node.parentId);
    const geometry = resolveNodeGeometry(node, parent, {
      nodeOrigin: [...nodeOrigin],
      nodeExtent: infiniteExtent,
      elevateNodesOnSelect: false,
      zIndexMode: 'basic',
    });
    geometries.set(node.id, geometry);
    internals.set(node.id, toInternalNode(node, geometry));
  }
  return {
    geometry: { nodes: internals, children: (id) => getChildIds(id, index) },
    options: {
      minWidth: defaults.resizeMinSize,
      minHeight: defaults.resizeMinSize,
      maxWidth: defaults.resizeMaxSize,
      maxHeight: defaults.resizeMaxSize,
      keepAspectRatio: defaults.resizeKeepAspectRatio,
      snapToGrid: false,
      snapGrid: [15, 15],
      nodeOrigin,
      ...options,
    },
    viewport,
  };
}

const at = (x: number, y: number, more: Partial<PointerSample> = {}): PointerSample => ({
  kind: 'pointer',
  pointerId: 1,
  pointerType: 'mouse',
  button: 0,
  buttons: 1,
  client: { x: x + 7, y: y + 9 },
  container: { x, y },
  flow: { x, y },
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
  target: {},
  ...more,
});

const arrow: KeySample = {
  kind: 'key',
  key: 'ArrowRight',
  code: 'ArrowRight',
  down: true,
  repeat: false,
  modifiers: { shift: false, control: false, alt: false, meta: false },
  time: 0,
};

function start(control: ControlPosition, context: Context, nodeId = 'n'): Step {
  const step = resizeSession.start({ nodeId, control, sample: at(0, 0) }, context);
  if (!step) throw new Error('declined');
  return step;
}

const changesOf = (effects: readonly ResizeEffect[]): NodeChange[] =>
  effects.flatMap((effect) => (effect.type === 'changes' ? [...effect.nodeChanges] : []));
const eventsOf = (effects: readonly ResizeEffect[]): [string, unknown][] =>
  effects.flatMap((effect) => (effect.type === 'event' ? [[effect.name, effect.detail]] : []));

type Run = Readonly<{ state: ResizeState; effects: readonly ResizeEffect[]; nodes: readonly Node[] }>;

/** Presses a control and drags it by each of the distances. The changes are applied after every step. */
function resize(
  nodes: readonly Node[],
  control: ControlPosition,
  distances: readonly XYPosition[],
  options: Partial<ResizeOptions> = {},
): Run {
  let current = nodes;
  let step = start(control, contextOf(current, options));
  for (const { x, y } of distances) {
    step = resizeSession.move(step.state, at(x, y), contextOf(current, options));
    current = applyNodeChanges(current, changesOf(step.effects));
  }
  return { ...step, nodes: current };
}

const find = (nodes: readonly Node[], id: string): Node => {
  const node = nodes.find((candidate) => candidate.id === id);
  if (!node) throw new Error(`no node ${id}`);
  return node;
};
const rectOf = (nodes: readonly Node[], id = 'n'): Rect => {
  const { position, measured } = find(nodes, id);
  return { ...position, width: measured?.width ?? 0, height: measured?.height ?? 0 };
};
/** The rectangle of a node on the canvas. */
const boxOf = (nodes: readonly Node[], id: string, options: Partial<ResizeOptions> = {}): Rect => {
  const node = contextOf(nodes, options).geometry.nodes.get(id);
  if (!node) throw new Error(`no node ${id}`);
  const { width = 0, height = 0 } = node.measured;
  return { ...node.internals.positionAbsolute, width, height };
};

describe('the eight controls', () => {
  it.each<[ControlPosition, Rect]>([
    ['right', { x: 50, y: 50, width: 120, height: 60 }],
    ['bottom', { x: 50, y: 50, width: 100, height: 70 }],
    ['bottom-right', { x: 50, y: 50, width: 120, height: 70 }],
    ['left', { x: 70, y: 50, width: 80, height: 60 }],
    ['top', { x: 50, y: 60, width: 100, height: 50 }],
    ['top-left', { x: 70, y: 60, width: 80, height: 50 }],
    ['top-right', { x: 50, y: 60, width: 120, height: 50 }],
    ['bottom-left', { x: 70, y: 50, width: 80, height: 70 }],
  ])('%s moves the sides it stands for', (control, expected) => {
    const { nodes } = resize([nodeAt('n', 50, 50)], control, [{ x: 20, y: 10 }]);
    expect(rectOf(nodes)).toEqual(expected);
  });

  it.each(['right', 'bottom', 'bottom-right'] as const)('%s returns no position change', (control) => {
    const { effects } = resize([nodeAt('n', 50, 50)], control, [{ x: 20, y: 10 }]);
    expect(changesOf(effects).map(({ type }) => type)).toEqual(['dimensions']);
  });

  it('starts where the node is drawn, also when an extent holds it elsewhere', () => {
    const extent: Node['extent'] = [
      [0, 0],
      [200, 200],
    ];
    const { effects } = start('left', contextOf([nodeAt('n', 500, 500, { extent })]));
    expect(eventsOf(effects)).toEqual([['resizeStart', { x: 100, y: 140, width: 100, height: 60 }]]);
  });

  it('counts whole flow units, at any zoom', () => {
    const context = contextOf([nodeAt('n', 0, 0)], {}, { x: 13, y: 5, zoom: 2 });
    const { effects } = resizeSession.move(start('right', context).state, at(41, 0), context);
    expect(eventsOf(effects)).toMatchObject([['resize', { width: 120 }]]);
  });
});

describe('limits', () => {
  it('stops at the smallest and the largest size', () => {
    const options = { minWidth: 40, maxWidth: 150, minHeight: 30, maxHeight: 90 };
    const nodes = [nodeAt('n', 0, 0)];
    expect(rectOf(resize(nodes, 'bottom-right', [{ x: 500, y: 500 }], options).nodes)).toMatchObject({
      width: 150,
      height: 90,
    });
    expect(rectOf(resize(nodes, 'top-left', [{ x: 500, y: 500 }], options).nodes)).toEqual({
      x: 60,
      y: 30,
      width: 40,
      height: 30,
    });
  });

  it.each(controls)('keeps the aspect ratio when the strongest of several limits decides (%s)', (control) => {
    const nodes = [nodeAt('p', 0, 0, { measured: { width: 400, height: 300 } })];
    nodes.push(nodeAt('n', 150, 120, { parentId: 'p', extent: 'parent' }));
    const { affectsX, affectsY } = getControlDirection(control);
    const outwards = { x: affectsX ? -900 : 900, y: affectsY ? -900 : 900 };
    const options = { keepAspectRatio: true, maxWidth: 380, maxHeight: 200 };
    const { x, y, width, height } = rectOf(resize(nodes, control, [outwards], options).nodes);
    expect(width).toBeGreaterThan(100);
    expect(width / height).toBeCloseTo(100 / 60, 9);
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(-1e-9);
    expect(x + width).toBeLessThanOrEqual(400 + 1e-9);
    expect(y + height).toBeLessThanOrEqual(300 + 1e-9);
    expect(height).toBeLessThanOrEqual(200 + 1e-9);
  });

  it('snaps the pointer to the grid', () => {
    const { nodes } = resize([nodeAt('n', 0, 0)], 'right', [{ x: 22, y: 0 }], { snapToGrid: true });
    expect(rectOf(nodes).width).toBe(115);
  });

  it('changes nothing until the pointer reaches the next point of the grid', () => {
    const { effects, state } = resize([nodeAt('n', 0, 0)], 'right', [{ x: 7, y: 0 }], { snapToGrid: true });
    expect(effects).toEqual([]);
    expect(state.status).toBe('active');
  });

  it.each<[NodeOrigin, Rect]>([
    [[0, 0], { x: 70, y: 60, width: 80, height: 50 }],
    [[0.5, 0.5], { x: 60, y: 55, width: 80, height: 50 }],
    [[1, 1], { x: 50, y: 50, width: 80, height: 50 }],
  ])('holds the far corner with the node origin %j', (nodeOrigin, expected) => {
    const nodes = [nodeAt('n', 50, 50)];
    const after = resize(nodes, 'top-left', [{ x: 20, y: 10 }], { nodeOrigin }).nodes;
    expect(rectOf(after)).toEqual(expected);
    const [old, now] = [boxOf(nodes, 'n', { nodeOrigin }), boxOf(after, 'n', { nodeOrigin })];
    expect([now.x + now.width, now.y + now.height]).toEqual([old.x + old.width, old.y + old.height]);
  });

  it('prefers the origin of the node to the one of the flow', () => {
    const { nodes } = resize([nodeAt('n', 50, 50, { origin: [1, 1] })], 'left', [{ x: 20, y: 0 }]);
    expect(rectOf(nodes)).toMatchObject({ x: 50, width: 80 });
  });

  it.each(['horizontal', 'vertical'] as const)('changes one dimension only (%s)', (resizeDirection) => {
    const nodes = [nodeAt('n', 50, 50), nodeAt('a', 5, 5, { parentId: 'n' })];
    const isHorizontal = resizeDirection === 'horizontal';
    const { nodes: after, effects } = resize(nodes, 'top-left', [{ x: 20, y: 10 }], { resizeDirection });
    expect(rectOf(after)).toEqual(
      isHorizontal ? { x: 70, y: 50, width: 80, height: 60 } : { x: 50, y: 60, width: 100, height: 50 },
    );
    expect(changesOf(effects)).toContainEqual(
      expect.objectContaining({ type: 'dimensions', setAttributes: isHorizontal ? 'width' : 'height' }),
    );
    expect(boxOf(after, 'a')).toEqual(boxOf(nodes, 'a'));
    const other = resize(nodes, isHorizontal ? 'top' : 'left', [{ x: 20, y: 10 }], { resizeDirection });
    expect(other.effects).toEqual([]);
  });

  it('has no aspect ratio to keep for a node without a size', () => {
    for (const measured of [{ width: 0, height: 60 }, { width: 100, height: 0 }, {}]) {
      const nodes = [nodeAt('n', 0, 0, { measured })];
      const { width, height } = rectOf(
        resize(nodes, 'bottom-right', [{ x: 20, y: 30 }], { keepAspectRatio: true }).nodes,
      );
      expect([width, height]).toEqual([(measured.width ?? 0) + 20, (measured.height ?? 0) + 30]);
    }
  });
});

describe('parents and children', () => {
  const parent = nodeAt('p', 10, 20, { measured: { width: 200, height: 150 } });

  it.each(controls)('a node bound to its parent stays inside it (%s)', (control) => {
    const nodes = [parent, nodeAt('n', 40, 30, { parentId: 'p', extent: 'parent' })];
    const { affectsX, affectsY, isHorizontal, isVertical } = getControlDirection(control);
    const outwards = { x: affectsX ? -900 : 900, y: affectsY ? -900 : 900 };
    const { x, y, width, height } = rectOf(resize(nodes, control, [outwards]).nodes);
    expect([x, x + width]).toEqual([isHorizontal && affectsX ? 0 : 40, isHorizontal && !affectsX ? 200 : 140]);
    expect([y, y + height]).toEqual([isVertical && affectsY ? 0 : 30, isVertical && !affectsY ? 150 : 90]);
  });

  it('a parent without a size does not hold a node', () => {
    for (const measured of [{}, { width: 200 }]) {
      const nodes = [nodeAt('p', 0, 0, { measured }), nodeAt('n', 0, 0, { parentId: 'p', extent: 'parent' })];
      const { state } = start('right', contextOf(nodes));
      expect(state.resize?.extent).toBeUndefined();
    }
  });

  it('a node whose parent is missing is resized like a root', () => {
    const nodes = [nodeAt('n', 40, 30, { parentId: 'gone', extent: 'parent', expandParent: true })];
    expect(rectOf(resize(nodes, 'left', [{ x: -50, y: 0 }]).nodes)).toMatchObject({ x: -10, width: 150 });
  });

  it.each<[string, Partial<Node>]>([
    ['is bound to it', { extent: 'parent' }],
    ['expands it', { expandParent: true }],
  ])('a parent stays around a child that %s', (_, more) => {
    const size = { measured: { width: 20, height: 10 } };
    const nodes = [
      nodeAt('n', 0, 0),
      nodeAt('a', 30, 20, { parentId: 'n', ...size, ...more }),
      nodeAt('b', 50, 35, { parentId: 'n', ...size, ...more }),
      nodeAt('free', 90, 55, { parentId: 'n', ...size }),
    ];
    expect(rectOf(resize(nodes, 'top-left', [{ x: 90, y: 50 }]).nodes)).toEqual({
      x: 30,
      y: 20,
      width: 70,
      height: 40,
    });
    expect(rectOf(resize(nodes, 'bottom-right', [{ x: -90, y: -50 }]).nodes)).toEqual({
      x: 0,
      y: 0,
      width: 70,
      height: 45,
    });
  });

  it('a child without a size counts as a point', () => {
    const nodes = [nodeAt('n', 0, 0), nodeAt('a', 30, 20, { parentId: 'n', extent: 'parent', measured: {} })];
    expect(rectOf(resize(nodes, 'bottom-right', [{ x: -90, y: -50 }]).nodes)).toMatchObject({ width: 30, height: 20 });
  });

  it('children get the opposite of what their parent moves', () => {
    const nodes = [nodeAt('n', 0, 0), nodeAt('a', 30, 20, { parentId: 'n' })];
    const { effects } = resize(nodes, 'top-left', [{ x: -20, y: -10 }]);
    expect(changesOf(effects)).toEqual([
      { id: 'n', type: 'position', position: { x: -20, y: -10 } },
      {
        id: 'n',
        type: 'dimensions',
        resizing: true,
        setAttributes: true,
        dimensions: { width: 120, height: 70 },
      },
      { id: 'a', type: 'position', position: { x: 50, y: 30 } },
    ]);
  });

  it('a node that expands its parent makes it grow, also from the top edge of the parent', () => {
    const nodes = [
      parent,
      nodeAt('n', 5, 0, { parentId: 'p', expandParent: true }),
      nodeAt('s', 60, 70, { parentId: 'p' }),
      nodeAt('a', 30, 20, { parentId: 'n' }),
    ];
    const { nodes: after } = resize(nodes, 'left', [
      { x: -5, y: 0 },
      { x: -25, y: 0 },
    ]);
    expect(rectOf(after, 'p')).toEqual({ x: -10, y: 20, width: 220, height: 150 });
    expect(boxOf(after, 'n')).toEqual({ x: -10, y: 20, width: 125, height: 60 });
    for (const id of ['s', 'a']) expect(boxOf(after, id)).toEqual(boxOf(nodes, id));
  });

  it('a node that expands its parent to the right gets no position', () => {
    const nodes = [parent, nodeAt('n', 100, 0, { parentId: 'p', expandParent: true })];
    const { effects } = resize(nodes, 'right', [{ x: 50, y: 0 }]);
    expect(changesOf(effects).map(({ id, type }) => [id, type])).toEqual([
      ['p', 'dimensions'],
      ['n', 'dimensions'],
    ]);
  });

  it('no child moves on screen, no bound child ends outside, and the far sides stay', async () => {
    const even = (min: number, max: number): fc.Arbitrary<number> => fc.integer({ min, max }).map((n) => n * 2);
    const point = (min: number, max: number): fc.Arbitrary<XYPosition> =>
      fc.record({ x: even(min, max), y: even(min, max) });
    const origin = fc.constantFrom<NodeOrigin[]>([0, 0], [0.5, 0.5], [1, 1], [1, 0]);
    const child = fc.record({ corner: point(0, 25), isBound: fc.boolean(), expandParent: fc.boolean(), origin });
    await checkProperty(
      fc.property(
        fc.record({
          origins: fc.record({ p: origin, n: origin }),
          corner: point(0, 25),
          isRoot: fc.boolean(),
          expandParent: fc.boolean(),
          children: fc.tuple(child, child),
          control: fc.constantFrom(...controls),
          distances: fc.array(point(-100, 100), { minLength: 1, maxLength: 5 }),
          keepAspectRatio: fc.boolean(),
          resizeDirection: fc.constantFrom(undefined, 'horizontal' as const, 'vertical' as const),
        }),
        (input) => {
          const placed = (id: string, corner: XYPosition, width: number, height: number, by: NodeOrigin): Node =>
            nodeAt(id, corner.x + by[0] * width, corner.y + by[1] * height, {
              measured: { width, height },
              origin: by,
            });
          const { origins, children, resizeDirection } = input;
          const nodes: Node[] = [
            placed('p', { x: 20, y: 40 }, 200, 160, origins.p),
            {
              ...placed('n', input.corner, 100, 80, origins.n),
              expandParent: input.expandParent,
              ...(input.isRoot ? {} : { parentId: 'p' }),
            },
            { ...placed('s', { x: 10, y: 10 }, 20, 20, [0, 0]), parentId: 'p' },
            ...children.map(({ corner, isBound, expandParent, origin: by }, index): Node => ({
              ...placed(`c${String(index)}`, corner, 20, 10, by),
              parentId: 'n',
              expandParent,
              ...(isBound ? { extent: 'parent' } : {}),
            })),
          ];
          // A parent grows by whole units, so a ratio with fractions can shift things by less than one.
          const keepAspectRatio = input.keepAspectRatio && (input.isRoot || !input.expandParent);
          const { nodes: after } = resize(nodes, input.control, input.distances, { keepAspectRatio, resizeDirection });

          const now = boxOf(after, 'n');
          for (const id of ['s', 'c0', 'c1']) {
            const [before, box] = [boxOf(nodes, id), boxOf(after, id)];
            expect(box.x).toBeCloseTo(before.x, 6);
            expect(box.y).toBeCloseTo(before.y, 6);
          }
          for (const [index, { isBound, expandParent }] of children.entries()) {
            if (!isBound && !expandParent) continue;
            const box = boxOf(after, `c${String(index)}`);
            expect(box.x).toBeGreaterThanOrEqual(now.x - 1e-6);
            expect(box.y).toBeGreaterThanOrEqual(now.y - 1e-6);
            expect(box.x + box.width).toBeLessThanOrEqual(now.x + now.width + 1e-6);
            expect(box.y + box.height).toBeLessThanOrEqual(now.y + now.height + 1e-6);
          }
          if (keepAspectRatio) return;
          const old = boxOf(nodes, 'n');
          const { affectsX, affectsY } = getControlDirection(input.control);
          expect(affectsX ? now.x + now.width : now.x).toBe(affectsX ? old.x + old.width : old.x);
          expect(affectsY ? now.y + now.height : now.y).toBe(affectsY ? old.y + old.height : old.y);
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('events and the veto', () => {
  it('reports start, resize and end with the parameters of upstream', () => {
    const nodes = [nodeAt('n', 0, 0)];
    const context = contextOf(nodes);
    const started = start('top-left', context);
    const [press, next, last] = [at(0, 0), at(-20, 10), at(400, 400)];
    expect(started.effects).toEqual([
      { type: 'event', name: 'resizeStart', detail: { x: 0, y: 0, width: 100, height: 60 }, sample: press },
    ]);
    const moved = resizeSession.move(started.state, next, context);
    const rect = { x: -20, y: 10, width: 120, height: 50 };
    expect(moved.effects).toMatchObject([
      { type: 'event', name: 'resize', detail: { ...rect, direction: [-1, 1] }, sample: next },
      { type: 'changes', live: true },
    ]);
    const ended = resizeSession.end(moved.state, last, contextOf(applyNodeChanges(nodes, changesOf(moved.effects))));
    expect(ended.state).toMatchObject({ status: 'ended', resize: null });
    expect(ended.effects).toEqual([
      { type: 'event', name: 'resizeEnd', detail: rect, sample: last },
      {
        type: 'changes',
        nodeChanges: [{ id: 'n', type: 'dimensions', resizing: false, dimensions: { width: 120, height: 50 } }],
        edgeChanges: [],
        live: false,
      },
    ]);
  });

  describe('with modifiers', () => {
    /** Moves every side that has moved on by this much. */
    const further =
      (by: number): ResizeModifier =>
      ({ x, y, width, height }, { start: first }) => {
        const left = x === first.x ? 0 : by;
        const top = y === first.y ? 0 : by;
        const right = x + width === first.x + first.width ? 0 : by;
        const bottom = y + height === first.y + first.height ? 0 : by;
        return { x: x - left, y: y - top, width: width + left + right, height: height + top + bottom };
      };

    it.each([
      ['right', { x: 50, y: 40, width: 123.5, height: 60 }],
      ['bottom', { x: 50, y: 40, width: 100, height: 73.5 }],
      ['top-left', { x: 26.5, y: 26.5, width: 123.5, height: 73.5 }],
    ] as const)('puts the %s side where they say, in order, and tells the outputs', (control, expected) => {
      const distance = control === 'top-left' ? { x: -20, y: -10 } : { x: 20, y: 10 };
      const modifiers = [further(1), further(2.5)];
      const { nodes, state, effects } = resize([nodeAt('n', 50, 40)], control, [{ x: 5, y: 5 }, distance], {
        modifiers,
      });
      expect(rectOf(nodes)).toEqual(expected);
      expect(eventsOf(effects)[0]?.[1]).toMatchObject(expected);
      const ended = resizeSession.end(state, at(0, 0), contextOf(nodes, { modifiers }));
      expect(eventsOf(ended.effects)).toEqual([['resizeEnd', expected]]);
    });

    it('keeps the limits, the extents, the ratio and the place of the children', () => {
      const modifiers = [further(8)];
      const limited = resize([nodeAt('n', 0, 0)], 'right', [{ x: 18, y: 0 }], { modifiers, maxWidth: 120 });
      expect(rectOf(limited.nodes).width).toBe(120);
      const parent = nodeAt('p', 0, 0, { measured: { width: 130, height: 90 } });
      const inside = nodeAt('n', 10, 0, { parentId: 'p', extent: 'parent' });
      expect(rectOf(resize([parent, inside], 'right', [{ x: 18, y: 0 }], { modifiers }).nodes).width).toBe(120);
      const ratio = resize([nodeAt('n', 0, 0)], 'right', [{ x: 12, y: 0 }], { modifiers, keepAspectRatio: true });
      expect(rectOf(ratio.nodes)).toEqual({ x: 0, y: 0, width: 120, height: 72 });
      const family = [nodeAt('n', 50, 40), nodeAt('a', 5, 6, { parentId: 'n' })];
      const moved = resize(family, 'left', [{ x: -12, y: 0 }], { modifiers }).nodes;
      expect(boxOf(moved, 'n')).toMatchObject({ x: 30, width: 120 });
      expect(boxOf(moved, 'a')).toMatchObject({ x: 55, y: 46 });
    });

    it('offers them the node on the canvas, without an axis that may not change, and who moves it', () => {
      const asked: unknown[] = [];
      const look: ResizeModifier = (rect, { nodeId, start: first, pointer, keepAspectRatio }) => {
        asked.push({ rect, nodeId, first, pointer, keepAspectRatio });
        return rect;
      };
      const options = { modifiers: [look], nodeOrigin: [0.5, 0.5] as const, resizeDirection: 'horizontal' as const };
      const nodes = [nodeAt('p', 100, 100), nodeAt('n', 0, 0, { parentId: 'p' })];
      const plain = resize(nodes, 'bottom-right', [{ x: 20, y: 10 }], { ...options, modifiers: [] });
      expect(resize(nodes, 'bottom-right', [{ x: 20, y: 10 }], options).nodes).toEqual(plain.nodes);
      const first = { x: 0, y: 40, width: 100, height: 60 };
      const offered = { rect: { ...first, width: 120 }, nodeId: 'n', first, keepAspectRatio: false };
      expect(asked.splice(0)).toEqual([{ ...offered, pointer: { x: 20, y: 10 } }]);
      resizeNode({ nodeId: 'n', control: 'right', delta: { x: 20, y: 0 }, sample: arrow }, contextOf(nodes, options));
      expect(asked).toEqual([{ ...offered, pointer: null }]);
    });
  });

  it('asks the veto for every frame, and a refused frame changes nothing', () => {
    const asked: ResizeParamsWithDirection[] = [];
    const shouldResize = (params: ResizeParamsWithDirection): boolean => {
      asked.push(params);
      return params.width <= 120;
    };
    const nodes = [
      nodeAt('p', 0, 0, { measured: { width: 200, height: 150 } }),
      nodeAt('n', 10, 0, { parentId: 'p', expandParent: true }),
      nodeAt('a', 30, 20, { parentId: 'n' }),
    ];
    const context = contextOf(nodes, { shouldResize });
    const started = start('left', context);
    const refused = resizeSession.move(started.state, at(-30, 0), context);
    expect(refused).toEqual({ state: started.state, effects: [] });
    const allowed = resizeSession.move(refused.state, at(-10, 0), context);
    expect(asked).toEqual([
      { x: 0, y: 0, width: 130, height: 60, direction: [-1, 0] },
      { x: 0, y: 0, width: 110, height: 60, direction: [-1, 0] },
    ]);
    expect(allowed).toEqual(resizeSession.move(started.state, at(-10, 0), context));
    expect(allowed.effects).toHaveLength(2);
  });
});

describe('the state machine', () => {
  const context = contextOf([nodeAt('n', 0, 0)]);

  it.each<[string, string, PointerSample]>([
    ['another button', 'n', at(0, 0, { button: 2 })],
    ['the control key', 'n', at(0, 0, { modifiers: { shift: false, control: true, alt: false, meta: false } })],
    ['an unknown node', 'gone', at(0, 0)],
  ])('declines %s', (_, nodeId, sample) => {
    expect(resizeSession.start({ nodeId, control: 'right', sample }, context)).toBeNull();
  });

  it('listens to the pointer that pressed the control only', () => {
    const { state } = start('right', context);
    const other = at(50, 0, { pointerId: 2 });
    expect(resizeSession.move(state, other, context)).toEqual({ state, effects: [] });
    expect(resizeSession.end(state, other, context)).toEqual({ state, effects: [] });
  });

  it('does nothing on a tick', () => {
    const { state } = start('right', context);
    const tick = { time: 1, viewportDelta: { x: 5, y: 5 } };
    expect(resizeSession.tick(state, tick, context)).toEqual({ state, effects: [] });
  });

  it('stays over', () => {
    const { state } = resizeSession.end(start('right', context).state, at(0, 0), context);
    for (const step of [
      resizeSession.move(state, at(50, 0), context),
      resizeSession.end(state, at(50, 0), context),
      resizeSession.cancel(state, context),
    ]) {
      expect(step).toEqual({ state, effects: [] });
    }
  });

  it('ends without a word when the node is gone', () => {
    const { state } = start('right', context);
    const empty = contextOf([]);
    for (const step of [resizeSession.move(state, at(50, 0), empty), resizeSession.end(state, at(50, 0), empty)]) {
      expect(step.state.status).toBe('ended');
      expect(step.effects).toEqual([]);
    }
  });

  it('names no child that is gone', () => {
    const nodes = [nodeAt('n', 0, 0), nodeAt('a', 5, 5, { parentId: 'n' }), nodeAt('b', 5, 5, { parentId: 'n' })];
    const { state } = start('left', contextOf(nodes));
    const { effects } = resizeSession.move(state, at(20, 0), contextOf(nodes.slice(0, 2)));
    expect(changesOf(effects).map(({ id }) => id)).toEqual(['n', 'n', 'a']);
  });

  it('ignores a child the index names and the flow does not have', () => {
    const { geometry, options, viewport } = contextOf([nodeAt('n', 0, 0), nodeAt('a', 5, 5, { parentId: 'n' })]);
    const { state } = start('left', { geometry: { ...geometry, children: () => ['gone', 'a'] }, options, viewport });
    expect([...(state.resize?.children.keys() ?? [])]).toEqual(['a']);
  });

  it('gives the same steps for the same inputs, as plain data, and changes no input', () => {
    const nodes = [nodeAt('n', 0, 0), nodeAt('a', 5, 5, { parentId: 'n', extent: 'parent' })];
    const before = structuredClone(nodes);
    const distances = [
      { x: -20, y: 5 },
      { x: 10, y: -5 },
    ];
    const first = resize(nodes, 'top-left', distances);
    expect(resize(nodes, 'top-left', distances)).toEqual(first);
    expect(structuredClone(first)).toEqual(first);
    expect(nodes).toEqual(before);

    const flow = contextOf(nodes);
    const { state } = start('top-left', flow);
    const kept = structuredClone(state);
    resizeSession.move(state, at(-20, 5), flow);
    expect(state).toEqual(kept);
  });
});

describe('cancel', () => {
  const nodes = [
    nodeAt('p', 0, 0, { measured: { width: 200, height: 150 }, width: 200, height: 150 }),
    nodeAt('n', 10, 0, { parentId: 'p', expandParent: true }),
    nodeAt('s', 60, 70, { parentId: 'p' }),
    nodeAt('a', 30, 20, { parentId: 'n' }),
  ];
  const run = resize(nodes, 'top-left', [
    { x: -20, y: -10 },
    { x: -40, y: 5 },
  ]);

  it('restores the node, its children and a parent that grew', () => {
    const { state, effects } = resizeSession.cancel(run.state, contextOf(run.nodes));
    expect(state).toMatchObject({ status: 'cancelled', resize: null });
    expect(effects).toMatchObject([{ type: 'changes', live: false }]);
    expect(run.nodes).not.toEqual(nodes);
    // The size attributes the node did not have before are gone again, too.
    expect(applyNodeChanges(run.nodes, changesOf(effects))).toEqual(nodes);
  });

  it('leaves out what was removed meanwhile', () => {
    const left = run.nodes.filter(({ id }) => id !== 'a');
    const { effects } = resizeSession.cancel(run.state, contextOf(left));
    expect(applyNodeChanges(left, changesOf(effects))).toEqual(nodes.filter(({ id }) => id !== 'a'));
  });

  it('has nothing to restore before the first frame', () => {
    const context = contextOf(nodes);
    const { state, effects } = resizeSession.cancel(start('left', context).state, context);
    expect(state.status).toBe('cancelled');
    expect(effects).toEqual([]);
  });
});

describe('resizeNode', () => {
  const nodes = [
    nodeAt('p', 0, 0, { measured: { width: 200, height: 150 } }),
    nodeAt('n', 20, 30, { parentId: 'p', extent: 'parent' }),
    nodeAt('a', 30, 20, { parentId: 'n' }),
  ];

  it.each(controls)('gives the effects of a pointer resize by the same distance (%s)', (control) => {
    for (const options of [{}, { keepAspectRatio: true }, { maxWidth: 104, maxHeight: 62, minWidth: 98 }]) {
      const context = contextOf(nodes, options);
      const moved = resizeSession.move(start(control, context).state, at(-5, 5), context);
      const effects = resizeNode({ nodeId: 'n', control, delta: { x: -5, y: 5 } }, context);
      const withoutCause = moved.effects.map((effect) =>
        effect.type === 'event' ? { ...effect, sample: null } : effect,
      );
      expect(effects.slice(1, 3)).toEqual(withoutCause);
      expect(eventsOf(effects).map(([name]) => name)).toEqual(['resizeStart', 'resize', 'resizeEnd']);
      expect(changesOf(effects).at(-1)).toMatchObject({ id: 'n', resizing: false });
    }
  });

  it('carries the key, and does not snap to the grid', () => {
    const context = contextOf(nodes, { snapToGrid: true });
    const effects = resizeNode({ nodeId: 'n', control: 'right', delta: { x: 5, y: 0 }, sample: arrow }, context);
    expect(eventsOf(effects)).toContainEqual(['resizeEnd', { x: 20, y: 30, width: 105, height: 60 }]);
    expect(effects.flatMap((effect) => (effect.type === 'event' ? [effect.sample] : []))).toEqual([
      arrow,
      arrow,
      arrow,
    ]);
  });

  it('gives nothing at an extent, after a veto and for an unknown node', () => {
    const wide = { nodeId: 'n', control: 'left', delta: { x: -30, y: 0 } } as const;
    const atEdge = applyNodeChanges(nodes, changesOf(resizeNode(wide, contextOf(nodes))));
    expect(rectOf(atEdge)).toMatchObject({ x: 0, width: 120 });
    expect(resizeNode(wide, contextOf(atEdge))).toEqual([]);
    expect(resizeNode(wide, contextOf(nodes, { shouldResize: () => false }))).toEqual([]);
    expect(resizeNode({ ...wide, nodeId: 'gone' }, contextOf(nodes))).toEqual([]);
  });
});

describe('getDimensionsAfterResize', () => {
  it('lets the strongest limit decide for both axes when the ratio is kept', () => {
    const rect = getDimensionsAfterResize({
      start: { x: 0, y: 0, width: 100, height: 50, pointerX: 0, pointerY: 0, aspectRatio: 2 },
      direction: getControlDirection('bottom-right'),
      pointer: { x: 100, y: 100 },
      limits: { minWidth: 0, minHeight: 0, maxWidth: 180, maxHeight: 70 },
      keepAspectRatio: true,
      nodeOrigin: [0, 0],
      extent: [
        [0, 0],
        [120, 500],
      ],
    });
    expect(rect).toEqual({ x: 0, y: 0, width: 120, height: 60 });
  });
});
