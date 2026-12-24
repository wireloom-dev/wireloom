import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import * as fc from 'fast-check';
import {
  GridIndex,
  LinearIndex,
  Position,
  edgePaths,
  getClosestHandle,
  getHandlePosition,
  getIntersectingNodes,
  getNearestPointOnPath,
  getNodeEntry,
  getNodesInViewport,
  isEdgeVisible,
  isNodeIntersecting,
  type Edge,
  type EdgePathFn,
  type HandleBounds,
  type InternalNode,
  type Node,
  type Rect,
  type XYPosition,
} from '@wireloom/kernel';
import type { LiveTransaction } from '../contracts';
import { testNode } from '../testing-internal';
import { SPATIAL_INDEX_FACTORY } from '../tokens';
import type { SpatialIndexFactory, Unregister } from '../types';
import { createSpatial, type SpatialHarness } from './spatial-harness.test-d';

/*
 * The service against a scan of everything, over generated writes of every kind (US-106-03, US-106-05,
 * US-106-06). The scan knows no index, no list of changes and no order but the one of the lists.
 */

const coordinate = fc.integer({ min: -600, max: 1400 });
const length = fc.integer({ min: 0, max: 300 });
const position = fc.record({ x: coordinate, y: coordinate });
const which = fc.nat({ max: 50 });
const kind = fc.constantFrom('default', 'straight', 'step', 'smoothstep', 'simplebezier', 'unknown');

const nodeFields = fc.record({
  position,
  width: fc.integer({ min: 1, max: 300 }),
  height: length,
  parent: fc.option(which, { freq: 3 }),
  hasHandles: fc.boolean(),
  hidden: fc.constantFrom(false, false, false, true),
  zIndex: fc.nat({ max: 3 }),
});
const edgeFields = fc.record({
  source: which,
  target: which,
  type: kind,
  hidden: fc.constantFrom(false, false, false, true),
  zIndex: fc.nat({ max: 3 }),
});

const write = fc.oneof(
  fc.record({ do: fc.constant('add' as const), node: nodeFields, index: which }),
  fc.record({ do: fc.constant('connect' as const), edge: edgeFields }),
  fc.record({ do: fc.constant('move' as const), at: which, position }),
  fc.record({ do: fc.constant('hide' as const), at: which }),
  fc.record({ do: fc.constant('select' as const), at: which }),
  fc.record({ do: fc.constant('resize' as const), at: which, width: length, height: length }),
  fc.record({ do: fc.constant('reparent' as const), at: which, parent: fc.option(which) }),
  fc.record({ do: fc.constant('measure' as const), at: which, width: length, height: length, x: length }),
  fc.record({ do: fc.constant('drag' as const), at: which, position }),
  fc.record({ do: fc.constant('drop' as const), rollback: fc.boolean() }),
  fc.record({ do: fc.constant('remove' as const), at: which }),
  fc.record({ do: fc.constant('disconnect' as const), at: which }),
  fc.record({ do: fc.constant('restyle' as const), at: which, edge: edgeFields, offset: length }),
  fc.record({ do: fc.constant('reverse' as const), edges: fc.boolean() }),
  fc.record({ do: fc.constant('replace' as const), nodes: fc.array(nodeFields, { maxLength: 6 }) }),
  fc.record({ do: fc.constant('declare' as const), node: nodeFields }),
  fc.record({ do: fc.constant('undeclare' as const), at: which }),
  fc.record({ do: fc.constant('origin' as const), x: fc.constantFrom(0, 0.5, 1) }),
);
const question = fc.record({
  rect: fc.record({ x: coordinate, y: coordinate, width: length, height: length }),
  partially: fc.boolean(),
  point: position,
  radius: fc.nat({ max: 400 }),
  viewport: fc.record({ x: coordinate, y: coordinate, zoom: fc.constantFrom(0.25, 0.5, 1, 2) }),
  at: which,
  effectsFirst: fc.boolean(),
  onLine: fc.boolean(),
});
type Write = typeof write extends fc.Arbitrary<infer T> ? T : never;
type Question = typeof question extends fc.Arbitrary<infer T> ? T : never;

const pick = <T>(list: readonly T[], at: number): T | undefined => list[at % Math.max(1, list.length)];

/** One flow and the things that are done to it. */
class Flow {
  readonly origin = signal<readonly [number, number]>([0, 0]);
  readonly flow: SpatialHarness;
  private created = 0;
  private drag: LiveTransaction | undefined;
  private readonly declared: { source: WritableSignal<Node>; end: Unregister }[] = [];

  constructor(factory: SpatialIndexFactory) {
    this.flow = createSpatial(
      [testNode('first', 0, 0), testNode('second', 200, 200)],
      [{ id: 'e', source: 'first', target: 'second' }],
      { onlyRenderVisibleElements: signal(true), nodeOrigin: this.origin as never },
      { provide: SPATIAL_INDEX_FACTORY, useValue: factory },
    );
  }

  private node({ position: { x, y }, width, height, parent, hasHandles, hidden, zIndex }: Fields): Node {
    this.created += 1;
    const parentId = parent === null ? undefined : pick(this.flow.nodes.ids(), parent);
    const { handles = [], ...node } = testNode(`n${this.created.toString()}`, x, y, { width, height, hidden, zIndex });
    return { ...node, ...(hasHandles && { handles }), ...(parentId !== undefined && { parentId }) };
  }

  private ends({ source, target, ...edge }: EdgeFields): Partial<Edge> {
    const ids = this.flow.nodes.ids();
    // Sometimes an edge has no node at one end.
    return {
      ...edge,
      source: pick(ids, source) ?? 'gone',
      target: target % 9 === 8 ? 'gone' : (pick(ids, target) ?? 'gone'),
    };
  }

  write(step: Write): void {
    const { nodes, edges, transactions } = this.flow;
    const id = 'at' in step ? pick(nodes.ids(), step.at) : undefined;
    const edgeId = 'at' in step ? pick(edges.ids(), step.at) : undefined;
    switch (step.do) {
      case 'add': {
        const item = this.node(step.node);
        const index = step.index % (this.flow.own.nodes().length + 1);
        transactions.commit({ nodeChanges: [{ type: 'add', id: item.id, item, index }] });
        return;
      }
      case 'connect':
        this.created += 1;
        edges.addEdges({ id: `e${this.created.toString()}`, ...this.ends(step.edge) } as Edge);
        return;
      case 'reverse':
        if (step.edges) edges.setEdges((list) => [...list].reverse());
        // As an application does it, without a transaction of the flow.
        else this.flow.own.nodes.update((list) => [...list].reverse());
        return;
      case 'replace':
        this.flow.own.nodes.update((list) => [...list.slice(0, 3), ...step.nodes.map((node) => this.node(node))]);
        return;
      case 'declare': {
        const source = signal(this.node(step.node));
        const end = nodes.attach({
          read: source,
          write: (next) => {
            source.set(next);
          },
        });
        this.declared.push({ source, end });
        return;
      }
      case 'undeclare':
        this.declared.splice(step.at % Math.max(1, this.declared.length), 1)[0]?.end();
        return;
      case 'origin':
        this.origin.set([step.x, step.x]);
        return;
      case 'drop':
        if (step.rollback) this.drag?.rollback();
        else this.drag?.commit();
        this.drag = undefined;
        return;
      case 'disconnect':
        edges.setEdges((list) => list.filter((edge) => edge.id !== edgeId));
        return;
      case 'restyle':
        if (edgeId !== undefined)
          edges.updateEdge(edgeId, { ...this.ends(step.edge), pathOptions: { offset: step.offset } });
        return;
    }
    if (id === undefined) return;
    switch (step.do) {
      case 'move':
        nodes.updateNode(id, { position: step.position });
        return;
      case 'hide':
        nodes.updateNode(id, (node) => ({ hidden: !node.hidden }));
        return;
      case 'select':
        nodes.updateNode(id, (node) => ({ selected: !node.selected }));
        return;
      case 'resize':
        nodes.updateNode(id, { width: step.width, height: step.height });
        return;
      case 'reparent':
        nodes.changeParent(id, step.parent === null ? null : (pick(nodes.ids(), step.parent) ?? null));
        return;
      case 'measure': {
        const { width, height } = nodes.geometry(id)?.dimensions ?? { width: 0, height: 0 };
        // Handles that change while the size stays are not noted: plan/icr/WP-106-changed-handles.md.
        if (width === step.width && height === step.height) return;
        const handle = { id: null, nodeId: id, position: Position.Right, y: 5, width: 4, height: 4 };
        nodes.setMeasurements([
          {
            id,
            dimensions: { width: step.width, height: step.height },
            handles: {
              source: [{ ...handle, type: 'source', x: step.x }],
              target: [{ ...handle, type: 'target', x: -step.x }],
            },
          },
        ]);
        return;
      }
      case 'drag': {
        // The same for a node that starts to be dragged where it is.
        const { position: from, dragging } = nodes.node(id) ?? {};
        const { x, y } = step.position;
        if (!dragging && from?.x === x && from.y === y) return;
        this.drag ??= transactions.begin({ label: 'drag' });
        this.drag.update({ nodeChanges: [{ type: 'position', id, position: { x, y }, dragging: true }] });
        return;
      }
      case 'remove':
        nodes.setNodes((list) => list.filter((node) => node.id !== id));
    }
  }

  /** The question, moved to the line of an edge when it asks for one. Few points are on a line by chance. */
  aim(question: Question): Question {
    const { edges } = this.flow;
    if (!question.onLine) return question;
    edges.list();
    const path = this.path(pick(edges.ids(), question.at) ?? '');
    return path === undefined ? question : { ...question, point: getNearestPointOnPath(path, question.point) };
  }

  private path(id: string): string | undefined {
    const { edges } = this.flow;
    const edge = edges.edge(id);
    const endpoints = edges.endpoints(id);
    if (!edge || !endpoints) return undefined;
    const paths: Partial<Record<string, EdgePathFn>> = edgePaths;
    return (paths[edge.type ?? 'default'] ?? edgePaths.default)({ ...endpoints, ...edge.pathOptions })[0];
  }

  /** What the service says. */
  answers({ rect, partially, point, radius, viewport, at, effectsFirst }: Question): Record<string, unknown> {
    const { spatial, nodes } = this.flow;
    this.flow.viewport.viewport.set(viewport);
    const inView = () => ({ visibleEdges: spatial.visibleEdgeIds(), visibleNodes: spatial.visibleNodeIds() });
    if (effectsFirst) TestBed.tick();
    const early = effectsFirst && inView();
    // The first question takes a waiting array over, so the ids are only read after it.
    const nodesIn = spatial.nodesIn(rect, partially);
    const target = { id: pick(nodes.ids(), at) ?? '' };
    const from = { nodeId: target.id, type: 'source' } as const;
    return {
      ...early,
      nodesIn,
      nodesAt: spatial.nodesAt(point),
      handlesNear: spatial.handlesNear(point, radius),
      edgesIn: spatial.edgesIn(rect),
      edgesAt: spatial.edgesAt(point, radius / 10),
      intersecting: getIntersectingNodes(spatial.nodeIndex, target, partially).map(({ id }) => id),
      isIntersecting: isNodeIntersecting(spatial.nodeIndex, target, rect, partially),
      closest: getClosestHandle(spatial.nodeIndex, point, radius, from),
      order: Array.from(spatial.nodeIndex.entries(), ({ id }) => id),
      // The signals have an array of the application after the effects, or after any question.
      ...inView(),
    };
  }

  /** What a scan says. */
  scan({ rect, partially, point, radius, viewport, at }: Question): Record<string, unknown> {
    const { nodes, edges } = this.flow;
    const all = nodes.ids().flatMap((id) => nodes.internalNode(id) ?? []);
    const index = new LinearIndex<InternalNode>();
    index.load(all.map(getNodeEntry));
    const { width, height } = this.flow.viewport.size();
    const pane = { x: 0, y: 0, width, height };
    const target = { id: pick(nodes.ids(), at) ?? '' };
    const ids = (list: readonly { id: string }[]): string[] => list.map(({ id }) => id);
    const distance = (a: XYPosition, b: XYPosition): number => Math.hypot(a.x - b.x, a.y - b.y);

    const edgesInside = (area: Rect, [x, y, zoom]: [number, number, number]): Edge[] =>
      edges.ids().flatMap((id) => {
        const edge = edges.edge(id);
        const source = edge && nodes.geometry(edge.source);
        const end = edge && nodes.geometry(edge.target);
        if (!source || !end) return [];
        const { width, height } = area;
        return isEdgeVisible({ source, target: end, width, height, transform: [x, y, zoom] }) ? [edge] : [];
      });
    const onTop = <T extends { id: string }>(list: readonly T[], z: (item: T) => number): string[] =>
      ids(
        list.map((item, order) => ({ id: item.id, order, z: z(item) })).sort((a, b) => b.z - a.z || b.order - a.order),
      );

    const handles = all
      .filter(({ hidden }) => !hidden)
      .flatMap(({ id, internals: { handleBounds } }): HandleBounds[] => {
        const geometry = nodes.geometry(id);
        const own = [...(handleBounds?.source ?? []), ...(handleBounds?.target ?? [])];
        return geometry
          ? own.map((handle) => ({ ...handle, ...getHandlePosition(geometry, handle, undefined, true) }))
          : [];
      });
    const hit = edges.ids().flatMap((id) => {
      const edge = edges.edge(id);
      const path = this.path(id);
      if (!edge || path === undefined || edge.hidden) return [];
      return distance(getNearestPointOnPath(path, point), point) <= radius / 10 ? [edge] : [];
    });

    return {
      visibleEdges: ids(edgesInside(pane, [viewport.x, viewport.y, viewport.zoom])),
      visibleNodes: ids(getNodesInViewport(index, pane, [viewport.x, viewport.y, viewport.zoom])),
      nodesIn: ids(getNodesInViewport(index, rect, [0, 0, 1], partially)),
      nodesAt: onTop(
        index
          .at(point)
          .map(({ value }) => value)
          .filter(({ hidden }) => !hidden),
        ({ internals }) => internals.z,
      ),
      handlesNear: handles
        .map((handle, order) => ({
          handle,
          order,
          far: Math.sqrt((handle.x - point.x) ** 2 + (handle.y - point.y) ** 2),
        }))
        .filter(({ far }) => far <= radius)
        .sort((a, b) => a.far - b.far || a.order - b.order)
        .map(({ handle }) => handle),
      edgesIn: ids(edgesInside(rect, [-rect.x, -rect.y, 1]).filter(({ hidden }) => !hidden)),
      edgesAt: onTop(hit, ({ id }) => edges.zIndex(id)),
      intersecting: ids(getIntersectingNodes(index, target, partially)),
      isIntersecting: isNodeIntersecting(index, target, rect, partially),
      closest: getClosestHandle(index, point, radius, { nodeId: target.id, type: 'source' }),
      order: ids(all),
    };
  }
}
type Fields = typeof nodeFields extends fc.Arbitrary<infer T> ? T : never;
type EdgeFields = typeof edgeFields extends fc.Arbitrary<infer T> ? T : never;

describe.each<[string, SpatialIndexFactory]>([
  ['GridIndex', () => new GridIndex()],
  ['LinearIndex', () => new LinearIndex()],
])('the service on the %s', (_, factory) => {
  // The writes also make nodes whose parent is gone, which the library warns about.
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockReturnValue();
  });

  it('answers like a scan after any writes', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.record({ writes: fc.array(write, { minLength: 1, maxLength: 6 }), question }), { maxLength: 12 }),
        (rounds) => {
          const flow = new Flow(factory);
          for (const { writes, question } of rounds) {
            for (const step of writes) flow.write(step);
            const aimed = flow.aim(question);
            const answers = flow.answers(aimed);
            expect(answers).toEqual(flow.scan(aimed));
          }
        },
      ),
      { seed: 0x1f10, numRuns: 500 },
    );
  });
});
