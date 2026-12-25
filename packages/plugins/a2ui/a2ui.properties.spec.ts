import type { Edge, Node, XYPosition } from '@wireloom/kernel';
import * as fc from 'fast-check';
import { defaultLimits, readGraph, type AgentGraph, type AgentGraphRules } from './agent-graph';
import { nextEdges, nextNodes, type FlowState } from './flow-state';
import { layeredLayout, settle, type FlowLayoutGraph, type FlowLayoutNode } from './layered-layout';

const rules: AgentGraphRules = { nodeTypes: ['task'], edgeTypes: [], limits: defaultLimits };

const id = fc.constantFrom('a', 'b', 'c', 'd', 'e', '1');
const coordinate = fc.integer({ min: -500, max: 500 });
const node = fc.record(
  {
    label: fc.constantFrom('A', 'B', '<img src=x onerror=alert(1)>'),
    type: fc.constantFrom('task', 'unknown'),
    x: coordinate,
    y: coordinate,
    slot: fc.constantFrom('card', ''),
    data: fc.record({ p: fc.integer({ min: 0, max: 3 }) }, { noNullPrototype: true }),
  },
  { requiredKeys: [], noNullPrototype: true },
);
const edge = fc.record({ source: id, target: id, label: fc.constantFrom('L', 'M') }, { noNullPrototype: true });
const nodes = fc.dictionary(id, node, { noNullPrototype: true });
const edges = fc.dictionary(id, edge, { noNullPrototype: true });

const stateOf = (graph: AgentGraph): FlowState => ({
  graph,
  direction: 'TB',
  places: new Map(
    [...graph.nodes].map(([key, { position }]): [string, XYPosition] => [key, position ?? { x: 0, y: 0 }]),
  ),
});

describe('what an agent sends', () => {
  it('never throws, whatever it is, and gives plain values', async () => {
    const anything = fc.anything({ withNullPrototype: true, withBigInt: true, withDate: true, withMap: true });
    const almost = fc.array(fc.oneof(anything, fc.record({ id: anything, x: anything, slot: anything })));
    await fc.assert(
      fc.property(fc.oneof(anything, almost), fc.oneof(anything, almost), anything, (some, others, positions) => {
        const graph = readGraph({ nodes: some, edges: others, positions }, rules);
        for (const each of graph.nodes.values()) {
          expect(typeof each.id).toBe('string');
          expect([undefined, 'task']).toContain(each.type);
        }
        for (const each of graph.edges.values()) {
          expect(graph.nodes.has(each.source) && graph.nodes.has(each.target)).toBe(true);
        }
        // It survives what a message has to survive.
        expect(() => structuredClone([...graph.nodes.values()])).not.toThrow();
      }),
    );
  });

  it('says the same as a list and as an object by id', async () => {
    await fc.assert(
      fc.property(nodes, edges, (some, others) => {
        const list = (all: Record<string, object>) => Object.entries(all).map(([key, each]) => ({ ...each, id: key }));
        const a = readGraph({ nodes: some, edges: others }, rules);
        const b = readGraph({ nodes: list(some), edges: list(others) }, rules);
        expect([b.nodes, b.edges]).toEqual([a.nodes, a.edges]);
      }),
    );
  });
});

describe('the changes of the flow', () => {
  it('give the same as starting over, and touch what has changed and nothing else', async () => {
    await fc.assert(
      fc.property(nodes, edges, nodes, edges, (n1, e1, n2, e2) => {
        const first = readGraph({ nodes: n1, edges: e1 }, rules);
        const second = readGraph({ nodes: { ...n1, ...n2 }, edges: { ...e1, ...e2 } }, rules, first);
        const [from, to] = [stateOf(first), stateOf(second)];
        const before = { nodes: nextNodes(from), edges: nextEdges(from) };
        const after = {
          nodes: nextNodes(to, { state: from, elements: before.nodes }),
          edges: nextEdges(to, { state: from, elements: before.edges }),
        };
        expect(after.nodes).toEqual(nextNodes(to));
        expect(after.edges).toEqual(nextEdges(to));

        const isKept = <Element extends Node | Edge>(was: readonly Element[], is: readonly Element[], key: string) =>
          was.find((each) => each.id === key) === is.find((each) => each.id === key);
        for (const [key, each] of second.nodes) {
          expect(isKept(before.nodes, after.nodes, key)).toBe(first.nodes.get(key) === each);
        }
        for (const [key, each] of second.edges) {
          expect(isKept(before.edges, after.edges, key)).toBe(first.edges.get(key) === each);
        }
        // The same again writes nothing at all.
        const again = readGraph({ nodes: { ...n1, ...n2 }, edges: { ...e1, ...e2 } }, rules, second);
        expect(nextNodes(stateOf(again), { state: to, elements: after.nodes })).toBe(after.nodes);
        expect(nextEdges(stateOf(again), { state: to, elements: after.edges })).toBe(after.edges);
      }),
    );
  });
});

describe('the layout', () => {
  const size = fc.integer({ min: 1, max: 300 });
  const graph: fc.Arbitrary<FlowLayoutGraph> = fc
    .record({
      boxes: fc.array(fc.record({ width: size, height: size, x: coordinate, y: coordinate, fixed: fc.boolean() }), {
        minLength: 1,
        maxLength: 14,
      }),
      ends: fc.array(fc.tuple(fc.nat({ max: 13 }), fc.nat({ max: 13 })), { maxLength: 24 }),
      direction: fc.constantFrom('TB' as const, 'LR' as const, 'BT' as const, 'RL' as const),
    })
    .map(({ boxes, ends, direction }) => ({
      nodes: boxes.map((box, index) => ({ id: String(index), ...box })),
      edges: ends
        .map(([from, to]) => [from % boxes.length, to % boxes.length] as const)
        .filter(([from, to]) => from !== to)
        .map(([from, to], index) => ({ id: String(index), source: String(from), target: String(to) })),
      direction,
      nodeSpacing: 40,
      layerSpacing: 60,
      incremental: false,
    }));

  const covers = (a: FlowLayoutNode, b: FlowLayoutNode): boolean =>
    // Half a pixel at each side is what rounding may cost.
    a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

  it('places every node once, and no two on each other', async () => {
    await fc.assert(
      fc.property(graph, (problem) => {
        const { positions } = layeredLayout.layout(problem);
        expect(positions.map((each) => each.id).sort()).toEqual(problem.nodes.map((each) => each.id).sort());
        const at = new Map(positions.map((each) => [each.id, each]));
        const placed = problem.nodes.map((each): FlowLayoutNode => ({ ...each, ...at.get(each.id) }));
        placed.forEach((a, index) => {
          for (const b of placed.slice(index + 1)) expect(covers(a, b)).toBe(false);
        });
      }),
    );
  });

  it('leaves the nodes with a place alone, and covers none of them', async () => {
    await fc.assert(
      fc.property(graph, (problem) => {
        const places = settle(problem, layeredLayout.layout(problem));
        const free = problem.nodes.filter(({ fixed }) => !fixed);
        expect([...places.keys()].sort()).toEqual(free.map((each) => each.id).sort());
        const placed = free.map((each): FlowLayoutNode => ({ ...each, ...places.get(each.id) }));
        const all = [...problem.nodes.filter(({ fixed }) => fixed), ...placed];
        placed.forEach((a) => {
          for (const b of all) if (a !== b) expect(covers(a, b)).toBe(false);
        });
      }),
    );
  });
});
